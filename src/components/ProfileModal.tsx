/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { BracketChampState, Team, UserProfile } from "../types";
import { TeamProfile } from "./TeamProfile";
import { UnifiedPlayerProfileView } from "./profile/UnifiedPlayerProfileView";
import { X, Gamepad2, Play, AlertCircle } from "lucide-react";
import { organizerService, PublicOrganizerProfile } from "../services/api/organizer.service";
import { teamService } from "../services/api/team.service";
import { OrganizerProfileCard } from "./OrganizerProfileCard";

interface ProfileModalProps {
  id: string;
  type: "player" | "team" | "organizer";
  nameFallback?: string;
  state: BracketChampState;
  onClose: () => void;
  currentUser?: any;
  onUpdateUser?: (updated: any) => void;
  onUpdateTeam?: (updated: any) => void;
  onViewProfile?: (id: string, type: "player" | "team" | "organizer", nameFallback?: string) => void;
  onSelectTournament?: (tournamentId: string) => void;
  matchContext?: any;
  onMatchClick?: (match: any) => void;
}

const findMatchById = (state: BracketChampState, matchId: string) => {
  for (const t of state.tournaments) {
    // Check main rounds
    if (t.rounds) {
      for (const r of t.rounds) {
        const found = r.matches?.find(m => m.id === matchId);
        if (found) return found;
      }
    }
    // Check groups
    if (t.groups) {
      for (const g of t.groups) {
        if (g.rounds) {
          for (const r of g.rounds) {
            const found = r.matches?.find(m => m.id === matchId);
            if (found) return found;
          }
        }
      }
    }
    // Check playoffRounds
    if (t.playoffRounds) {
      for (const r of t.playoffRounds) {
        const found = r.matches?.find(m => m.id === matchId);
        if (found) return found;
      }
    }
    // Check stages
    if (t.stages) {
      for (const s of t.stages) {
        if (s.rounds) {
          for (const r of s.rounds) {
            const found = r.matches?.find(m => m.id === matchId);
            if (found) return found;
          }
        }
        if (s.groups) {
          for (const g of s.groups) {
            if (g.rounds) {
              for (const r of g.rounds) {
                const found = r.matches?.find(m => m.id === matchId);
                if (found) return found;
              }
            }
          }
        }
        if (s.playoffRounds) {
          for (const r of s.playoffRounds) {
            const found = r.matches?.find(m => m.id === matchId);
            if (found) return found;
          }
        }
      }
    }
  }
  return null;
};

export const ProfileModal: React.FC<ProfileModalProps> = ({
  id,
  type,
  nameFallback,
  state,
  onClose,
  currentUser,
  onUpdateUser,
  onUpdateTeam,
  onViewProfile,
  onSelectTournament,
  matchContext,
  onMatchClick
}) => {
  // Focus trapping, Escape key, and focus restoration
  const modalRef = React.useRef<HTMLDivElement>(null);
  const lastActiveElementRef = React.useRef<HTMLElement | null>(null);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    lastActiveElementRef.current = document.activeElement as HTMLElement;
    return () => {
      const elem = lastActiveElementRef.current;
      if (elem) {
        setTimeout(() => elem.focus(), 50);
      }
    };
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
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
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const closeBtn = document.getElementById("profile-modal-close");
    if (closeBtn) {
      closeBtn.focus();
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  // Try to find the participant across tournaments in case id is a registration UUID
  const resolvedPlayerId = React.useMemo(() => {
    if (type !== "player") return id;
    for (const t of state.tournaments) {
      if (!t.participants) continue;
      const p = t.participants.find(part =>
        part.id === id ||
        part.registrationId === id ||
        part.userId === id ||
        part.playerProfileId === id
      );
      if (p) {
        return p.username || p.playerProfileId || p.userId || p.name || id;
      }
    }
    if (nameFallback && nameFallback !== "Player" && nameFallback !== "Unknown Competitor" && nameFallback !== "Player A" && nameFallback !== "Player B") {
      return nameFallback;
    }
    return id;
  }, [id, type, state.tournaments, nameFallback]);

  // Fast-path: local user lookup
  const localUser = React.useMemo(() => {
    if (type !== "player") return null;
    const searchId = id.toLowerCase();
    const searchResolved = resolvedPlayerId.toLowerCase();
    return state.users.find(u =>
      u.id === id ||
      u.id === resolvedPlayerId ||
      (u.username && (u.username.toLowerCase() === searchId || u.username.toLowerCase() === searchResolved)) ||
      (u.name && (u.name.toLowerCase() === searchId || u.name.toLowerCase() === searchResolved)) ||
      ((u as any).playerProfileId && ((u as any).playerProfileId === id || (u as any).playerProfileId === resolvedPlayerId)) ||
      ((u as any).userId && ((u as any).userId === id || (u as any).userId === resolvedPlayerId))
    ) || null;
  }, [id, type, resolvedPlayerId, state.users]);

  // Fast-path: local organizer lookup
  const localOrganizer = React.useMemo<PublicOrganizerProfile | null>(() => {
    if (type !== "organizer") return null;
    const searchId = id.toLowerCase();
    const searchResolved = (nameFallback || id).toLowerCase();

    // Check currentUser first
    const cu = state.currentUser;
    if (
      cu &&
      (cu.id.toLowerCase() === searchId ||
        cu.id.toLowerCase() === searchResolved ||
        cu.username?.toLowerCase() === searchId ||
        cu.username?.toLowerCase() === searchResolved ||
        cu.name?.toLowerCase() === searchId ||
        cu.name?.toLowerCase() === searchResolved ||
        (cu.organizerProfileId && cu.organizerProfileId.toLowerCase() === searchId))
    ) {
      return {
        id: cu.organizerProfileId || cu.id,
        userId: cu.id,
        organizationName: cu.orgName || cu.name || cu.username || "Organizer",
        organizationLogo: cu.brandingLogoUrl || cu.orgLogoUrl || cu.avatarUrl || null,
        website: cu.orgWebsite || null,
        description: cu.bio || "Tournament Organizer",
        verified: false,
        user: {
          id: cu.id,
          displayName: cu.name,
          photoUrl: cu.avatarUrl || null,
          email: cu.email,
          username: cu.username,
        }
      };
    }

    // Check users array
    const u = state.users.find(user =>
      user.id.toLowerCase() === searchId ||
      user.id.toLowerCase() === searchResolved ||
      user.username?.toLowerCase() === searchId ||
      user.username?.toLowerCase() === searchResolved ||
      user.name?.toLowerCase() === searchId ||
      user.name?.toLowerCase() === searchResolved ||
      (user.organizerProfileId && user.organizerProfileId.toLowerCase() === searchId)
    );

    if (u) {
      return {
        id: u.organizerProfileId || u.id,
        userId: u.id,
        organizationName: u.orgName || u.name || u.username || "Organizer",
        organizationLogo: u.brandingLogoUrl || u.orgLogoUrl || u.avatarUrl || null,
        website: u.orgWebsite || null,
        description: u.bio || "Tournament Organizer",
        verified: false,
        user: {
          id: u.id,
          displayName: u.name,
          photoUrl: u.avatarUrl || null,
          email: u.email,
          username: u.username,
        }
      };
    }

    return null;
  }, [id, type, nameFallback, state.currentUser, state.users]);

  const [fetchedOrganizer, setFetchedOrganizer] = React.useState<PublicOrganizerProfile | null>(null);
  const [isOrganizerLoading, setIsOrganizerLoading] = React.useState<boolean>(type === "organizer" && !localOrganizer);
  const [organizerFetchError, setOrganizerFetchError] = React.useState<{ status?: number; message: string } | null>(null);

  // Fetch organizer profile
  React.useEffect(() => {
    if (type !== "organizer") {
      setIsOrganizerLoading(false);
      setOrganizerFetchError(null);
      return;
    }

    const targetOrgId = id || nameFallback;
    if (!targetOrgId || targetOrgId.trim() === "") {
      setIsOrganizerLoading(false);
      setOrganizerFetchError({ status: 404, message: "Organizer profile not found." });
      return;
    }

    if (!localOrganizer) {
      setIsOrganizerLoading(true);
    }

    organizerService.getPublicOrganizerProfile(targetOrgId)
      .then(profile => {
        if (!isMountedRef.current) return;
        if (profile) {
          setFetchedOrganizer(profile);
          setOrganizerFetchError(null);
        } else if (!localOrganizer) {
          setOrganizerFetchError({ status: 404, message: "Organizer profile not found." });
        }
      })
      .catch((err: any) => {
        if (!isMountedRef.current) return;
        if (!localOrganizer) {
          setOrganizerFetchError({ status: 404, message: err?.message || "Organizer profile not found." });
        }
      })
      .finally(() => {
        if (isMountedRef.current) {
          setIsOrganizerLoading(false);
        }
      });
  }, [id, type, nameFallback, Boolean(localOrganizer)]);

  // Reset organizer errors when target identifier changes
  React.useEffect(() => {
    setFetchedOrganizer(null);
    setOrganizerFetchError(null);
  }, [id, resolvedPlayerId]);

  const userObj = localUser;
  const organizerObj = fetchedOrganizer || localOrganizer;
  const localTeam = type === "team" ? state.teams.find(t => t.id === id) || null : null;
  const [fetchedTeam, setFetchedTeam] = React.useState<Team | null>(null);
  const [isTeamLoading, setIsTeamLoading] = React.useState<boolean>(type === "team" && !localTeam);

  React.useEffect(() => {
    setFetchedTeam(null);
    if (type !== "team" || localTeam || !id) {
      setIsTeamLoading(false);
      return;
    }
    setIsTeamLoading(true);
    teamService
      .getTeam(id)
      .then((team) => {
        if (isMountedRef.current) {
          setFetchedTeam(team);
        }
      })
      .catch(() => {
        if (isMountedRef.current) {
          setFetchedTeam(null);
        }
      })
      .finally(() => {
        if (isMountedRef.current) {
          setIsTeamLoading(false);
        }
      });
  }, [id, type, localTeam]);

  const teamObj = localTeam || fetchedTeam;

  // Protect developer profile visibility
  if (userObj?.role === "DEVELOPER" && state.currentUser?.role !== "DEVELOPER") {
    return null;
  }

  const isMock = type === "player" ? Boolean(userObj?.isMock) : Boolean(teamObj?.isMock);
  const isSelf = type === "player"
    ? Boolean(state.currentUser && (state.currentUser.id === id || state.currentUser.id === resolvedPlayerId || (state.currentUser.username && state.currentUser.username.toLowerCase() === resolvedPlayerId.toLowerCase())))
    : type === "organizer"
      ? Boolean(state.currentUser && (state.currentUser.id === organizerObj?.userId || state.currentUser.organizerProfileId === organizerObj?.id || (organizerObj?.user?.username && state.currentUser.username === organizerObj.user.username)))
      : false;
  const isCaptain = type === "team" && state.currentUser && teamObj?.captainId === state.currentUser.id;

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-950/75 backdrop-blur-sm p-4 md:p-6 overflow-y-auto animate-fadeIn py-12 md:py-16 cursor-pointer" 
      id="profile-modal-overlay"
      onClick={handleBackdropClick}
    >
      <div 
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-display-name"
        className="relative w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden cursor-default" 
        id="profile-modal-container"
      >
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/40">
          <div className="flex items-center gap-3">
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
              isMock
                ? "bg-rose-600/10 text-rose-400 border border-rose-500/20"
                : type === "player"
                  ? "bg-blue-600/10 text-blue-400 border border-blue-500/20"
                  : type === "organizer"
                    ? "bg-indigo-600/10 text-indigo-400 border border-indigo-500/20"
                    : "bg-emerald-600/10 text-emerald-400 border border-emerald-500/20"
            }`}>
              {isMock
                ? "Practice Competitor"
                : type === "player"
                  ? "Player Profile"
                  : type === "organizer"
                    ? "Organizer Profile"
                    : "Team Profile"}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">
              ID: {type === "player"
                ? (userObj?.username || userObj?.id?.substring(0, 10) || id.substring(0, 10))
                : type === "organizer"
                  ? (organizerObj?.organizationName || organizerObj?.id?.substring(0, 10) || id.substring(0, 10))
                  : id.substring(0, 10)}
            </span>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-950/40 border border-slate-800 hover:bg-slate-800 hover:text-white text-slate-400 transition cursor-pointer"
            id="profile-modal-close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          {type === "player" ? (
            <UnifiedPlayerProfileView
              mode={isMock && isSelf ? "self" : "public"}
              identifier={resolvedPlayerId || id}
              currentUser={isMock && userObj ? userObj : (currentUser || state.currentUser)}
              state={state}
              isShowcase={Boolean(isMock)}
              compactContainer={true}
              onSelectTournament={(tourneySlugOrId) => {
                onSelectTournament?.(tourneySlugOrId);
                onClose();
              }}
              onViewTeam={(teamId, teamName) => {
                onViewProfile?.(teamId, "team", teamName);
              }}
              onViewPlayer={(usernameOrId, displayName) => {
                onViewProfile?.(usernameOrId, "player", displayName);
              }}
            />
          ) : type === "organizer" && isOrganizerLoading && !organizerObj ? (
            <div className="py-16 px-6 text-center text-slate-400 animate-fadeIn flex flex-col items-center justify-center">
              <div className="h-10 w-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4" />
              <p className="text-sm font-semibold text-slate-200">Loading organizer profile...</p>
              <p className="text-xs text-slate-500 mt-1">Retrieving official organization records</p>
              <button
                onClick={onClose}
                className="mt-6 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : type === "organizer" && organizerFetchError && !organizerObj ? (
            <div className="py-16 px-6 text-center text-slate-300 animate-fadeIn flex flex-col items-center justify-center">
              <AlertCircle className="w-10 h-10 text-rose-400 mb-3" />
              <p className="text-sm font-semibold text-rose-400">Organizer profile not found.</p>
              <p className="text-xs text-slate-400 mt-2 max-w-sm">{organizerFetchError.message}</p>
              <button
                onClick={onClose}
                className="mt-6 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : type === "organizer" && !organizerObj ? (
            <div className="py-16 px-6 text-center text-slate-400 animate-fadeIn flex flex-col items-center justify-center">
              <p className="text-sm font-semibold text-slate-200">Organizer profile not found.</p>
              <button
                onClick={onClose}
                className="mt-6 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : type === "team" && isTeamLoading && !teamObj ? (
            <div className="py-16 px-6 text-center text-slate-400 animate-fadeIn flex flex-col items-center justify-center">
              <div className="h-10 w-10 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
              <p className="text-sm font-semibold text-slate-200">Loading team profile...</p>
              <p className="text-xs text-slate-500 mt-1">Retrieving roster and team details</p>
            </div>
          ) : type === "team" && !teamObj ? (
            <div className="py-16 px-6 text-center text-slate-400 animate-fadeIn flex flex-col items-center justify-center">
              <p className="text-sm font-semibold text-slate-200">Team profile not found.</p>
              <button
                onClick={onClose}
                className="mt-6 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : type === "organizer" && organizerObj ? (
            <OrganizerProfileCard
              organizerData={organizerObj}
              state={state}
              onClose={onClose}
              onSelectTournament={onSelectTournament}
              isSelf={isSelf}
            />
          ) : (
            <TeamProfile
              teamId={id}
              teamData={teamObj}
              state={state}
              onClose={onClose}
              onViewPlayer={(playerId) => {
                if (onViewProfile) onViewProfile(playerId, "player");
              }}
              onMatchClick={onMatchClick}
              isCaptain={isCaptain}
            />
          )}

          {/* Active Context banner (from Match Workspace or bracket navigation) */}
          {matchContext && type === "player" && (
            <div className="p-4 rounded-2xl border border-blue-500/20 bg-blue-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0">
                  <Gamepad2 className="h-4 w-4 text-blue-400" />
                </div>
                <div className="text-left">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-mono font-bold tracking-wider text-blue-400 uppercase">
                      Current Matchup
                    </span>
                    <span className="text-[10px] text-slate-500">•</span>
                    <span className="text-[10px] font-mono text-slate-400 truncate max-w-[150px]">
                      {matchContext.tournamentName}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-100 truncate">
                    vs. <span className="text-blue-300 font-extrabold">{matchContext.opponentName}</span>
                    <span className="text-slate-500 font-normal ml-1.5 font-mono">
                      ({matchContext.roundName} • {matchContext.matchFormat})
                    </span>
                  </h4>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3.5 border-t sm:border-t-0 border-slate-850/60 pt-2.5 sm:pt-0 shrink-0">
                <div className="flex flex-col items-end">
                  <span className="text-[8px] font-mono uppercase tracking-wider text-slate-500 font-bold">
                    Score / Status
                  </span>
                  <span className="text-xs font-bold font-mono text-slate-200">
                    {matchContext.status === "Completed" ? (
                      <span className="text-emerald-400 font-extrabold">Completed • {matchContext.scoreA ?? 0} - {matchContext.scoreB ?? 0}</span>
                    ) : matchContext.status === "Live" ? (
                      <span className="text-blue-400 font-extrabold animate-pulse">LIVE • {matchContext.scoreA ?? 0} - {matchContext.scoreB ?? 0}</span>
                    ) : (
                      <span className="text-slate-400">{matchContext.status}</span>
                    )}
                  </span>
                </div>

                <button
                  onClick={() => {
                    const actualMatch = findMatchById(state, matchContext.matchId);
                    if (actualMatch && onMatchClick) {
                      onMatchClick(actualMatch);
                    } else {
                      alert("Match not found or cannot be opened.");
                    }
                  }}
                  className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-xs font-bold text-white rounded-xl shadow-lg shadow-blue-950/40 hover:shadow-blue-900/30 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                  type="button"
                >
                  <Play className="h-3 w-3 fill-white text-white" />
                  View Match
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-950/40 border-t border-slate-800 text-center text-[10px] text-slate-500 font-mono">
          © BracTrac Statistics Engine • Real-time Automatic Career History
        </div>

      </div>
    </div>
  );
};
