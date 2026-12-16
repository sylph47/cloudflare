/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Team, Tournament, Match, MatchStatus, UserProfile, UserRole } from "../types";
import { 
  Users, 
  Trophy, 
  ShieldAlert, 
  Trash2, 
  Plus, 
  Settings, 
  UserPlus, 
  UserCheck, 
  Save, 
  Info,
  Sparkles,
  Mail,
  Check,
  X as XIcon
} from "lucide-react";
import { ConfirmationModal } from "./ConfirmationModal";
import { IdentityService } from "./IdentityService";
import { InvitePlayerModal } from "./InvitePlayerModal";

interface TeamDashboardProps {
  teams: Team[];
  tournaments: Tournament[];
  onSelectTournament: (tourney: Tournament) => void;
  onSystemLog: (text: string) => void;
  currentUser?: UserProfile | null;
  onUpdateTeams?: (teams: Team[]) => void;
}

export const TeamDashboard: React.FC<TeamDashboardProps> = ({
  teams,
  tournaments,
  onSelectTournament,
  onSystemLog,
  currentUser,
  onUpdateTeams
}) => {
  const normalizedUserName = currentUser?.name === "TenZ (Tyson Ngo)" ? "TenZ" : (currentUser?.name || "");

  // Find user's active team on the platform
  const senTeam = teams.find(t => 
    t.captainId === currentUser?.id || 
    t.memberNames.some(m => m.toLowerCase() === normalizedUserName.toLowerCase())
  );

  // States for management actions
  const [isEditingProfile, setIsEditingProfile] = React.useState(false);
  const [editedName, setEditedName] = React.useState(senTeam?.name || "");
  const [editedTag, setEditedTag] = React.useState(senTeam?.tag || "");
  const [newMemberName, setNewMemberName] = React.useState("");
  
  // States for team creation (if none exists)
  const [newTeamName, setNewTeamName] = React.useState("");
  const [newTeamTag, setNewTeamTag] = React.useState("");

  // States for Verified Team Invitations
  const [isInviteModalOpen, setIsInviteModalOpen] = React.useState(false);
  const [inviteTrigger, setInviteTrigger] = React.useState(0);

  // Custom Confirmation Modal state
  const [confirmModal, setConfirmModal] = React.useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    isDestructive?: boolean;
    confirmText?: string;
  }>({
    isOpen: false,
    title: "",
    description: "",
    onConfirm: () => {},
    isDestructive: false,
    confirmText: "Confirm"
  });

  // Sync edit states when senTeam changes
  React.useEffect(() => {
    if (senTeam) {
      setEditedName(senTeam.name);
      setEditedTag(senTeam.tag);
    }
  }, [senTeam]);

  // If no team exists, show Team Setup / Registration Wizard
  if (!senTeam) {
    const activeIdent = currentUser ? IdentityService.getIdentityById(currentUser.id) : null;
    const pendingInvites = activeIdent ? IdentityService.getInvitationsForPlayer(activeIdent.bcid) : [];

    const handleAcceptInvite = (invite: any) => {
      if (!onUpdateTeams) return;
      IdentityService.updateInvitationStatus(invite.id, 'ACCEPTED');

      const targetTeam = teams.find(t => t.id === invite.teamId);
      if (!targetTeam) return;

      const updatedPlayers = [...(targetTeam.players || [])];
      if (currentUser && !updatedPlayers.some(p => p.id === currentUser.id)) {
        updatedPlayers.push(currentUser);
      }

      const currentNames = [...(targetTeam.memberNames || [])];
      const nameToAdd = currentUser?.name || "Player";
      if (!currentNames.some(n => n.toLowerCase() === nameToAdd.toLowerCase())) {
        currentNames.push(nameToAdd);
      }

      const updated = {
        ...targetTeam,
        players: updatedPlayers,
        memberNames: currentNames
      };

      onUpdateTeams(teams.map(t => t.id === targetTeam.id ? updated : t));
      onSystemLog(`Roster Invitation: Accepted invite to join team "${targetTeam.name}".`);
      setInviteTrigger(prev => prev + 1);
    };

    const handleDeclineInvite = (inviteId: string) => {
      IdentityService.updateInvitationStatus(inviteId, 'DECLINED');
      onSystemLog(`Roster Invitation: Declined team invitation.`);
      setInviteTrigger(prev => prev + 1);
    };

    return (
      <div className="max-w-xl mx-auto my-12 space-y-6 text-left">
        {/* Pending Invitations list */}
        {pendingInvites.length > 0 && (
          <div className="p-6 border border-blue-900 bg-slate-950 rounded-3xl space-y-4" id="pending-team-invitations-panel">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-600/10 border border-blue-900 text-blue-400 flex items-center justify-center shrink-0">
                <Mail className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-xs font-black text-slate-100">Roster Invitations ({pendingInvites.length})</h3>
                <p className="text-[10px] text-slate-400 font-medium">Captains have requested your alignment to their team rosters.</p>
              </div>
            </div>

            <div className="space-y-3">
              {pendingInvites.map(invite => (
                <div 
                  key={invite.id}
                  className="flex justify-between items-center bg-slate-900 border border-slate-850 p-3.5 rounded-2xl gap-4"
                  id={`invite-row-${invite.id}`}
                >
                  <div className="min-w-0">
                    <span className="text-xs font-black text-slate-100 block truncate">{invite.teamName}</span>
                    <span className="text-[10px] text-slate-400 block font-medium font-mono">Invited by Captain: <strong className="text-slate-300">{invite.captainName}</strong></span>
                  </div>

                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => handleAcceptInvite(invite)}
                      className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-black rounded-lg transition cursor-pointer flex items-center gap-1"
                      id={`btn-accept-invite-${invite.id}`}
                    >
                      <Check className="h-3 w-3" />
                      <span>Join</span>
                    </button>
                    <button
                      onClick={() => handleDeclineInvite(invite.id)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 text-[11px] font-black rounded-lg transition cursor-pointer flex items-center gap-1"
                      id={`btn-decline-invite-${invite.id}`}
                    >
                      <XIcon className="h-3 w-3" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-8 border border-slate-800 bg-slate-950 rounded-3xl space-y-6" id="team-creation-wizard">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600/10 border border-blue-900 text-blue-400 flex items-center justify-center">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">Establish Roster Team</h2>
              <p className="text-xs text-slate-400">You are currently not associated with an official platform team.</p>
            </div>
          </div>

          <div className="p-4 bg-blue-950/20 border border-blue-900/30 rounded-xl flex gap-3">
            <Info className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Registering a team profile assigns you as the <strong>Team Captain</strong>. Team Captains hold exclusive control over internal team configurations, roster management, transfer of captaincy, and settings.
            </p>
          </div>

          <form 
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTeamName.trim() || !newTeamTag.trim() || !onUpdateTeams || !currentUser) return;
              if (teams.some(t => t.tag.toUpperCase() === newTeamTag.toUpperCase().trim())) {
                alert("A team with this tag already exists.");
                return;
              }
              const newTeam: Team = {
                id: `team-${Date.now()}`,
                name: newTeamName.trim(),
                teamName: newTeamName.trim(),
                tag: newTeamTag.toUpperCase().trim(),
                captainId: currentUser.id,
                players: [currentUser],
                substitutePlayers: [],
                teamSize: 5,
                substituteLimit: 0,
                registrationApproved: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                memberNames: [normalizedUserName || "TenZ"],
                founderId: currentUser.id,
                founderName: normalizedUserName || "TenZ"
              };
              onUpdateTeams([...teams, newTeam]);
              onSystemLog(`Team Registration: Created new team "${newTeam.name}" with Tag [${newTeam.tag}].`);
              setNewTeamName("");
              setNewTeamTag("");
            }} 
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-mono text-slate-500 font-bold">Team Name</label>
              <input
                type="text"
                placeholder="e.g. Sentinels Esports"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 transition"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-mono text-slate-500 font-bold">Short Tag (Max 4 chars)</label>
              <input
                type="text"
                placeholder="e.g. SEN"
                maxLength={4}
                value={newTeamTag}
                onChange={(e) => setNewTeamTag(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white uppercase placeholder-slate-500 focus:outline-none focus:border-blue-600 transition"
                required
              />
            </div>

            <button 
              type="submit" 
              className="w-full rounded-xl bg-blue-700 py-2.5 text-xs font-bold text-white hover:bg-blue-800 transition shadow-lg shadow-blue-900/10 cursor-pointer"
            >
              Create Team Profile
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Determine if logged in user is the Captain
  // Tyson Ngo is mock captain of team-1 (Sentinels)
  const isCaptain = senTeam.captainId === currentUser?.id;

  // Statistics Calculations
  const teamMemberNames = senTeam.memberNames;
  const teamMatches: { match: Match; tournament: Tournament }[] = [];
  
  tournaments.forEach(t => {
    const allRounds = [...t.rounds];
    if (t.groups) t.groups.forEach(g => allRounds.push(...g.rounds));
    if (t.playoffRounds) allRounds.push(...t.playoffRounds);

    const isDemoOrMock = senTeam.id === "team-1" || senTeam.isMock;
    allRounds.forEach(r => {
      r.matches.forEach(m => {
        let isMemberA = false;
        let isMemberB = false;

        if (isDemoOrMock) {
          isMemberA = teamMemberNames.some(mem => m.playerAName === mem || m.playerAName?.includes(mem));
          isMemberB = teamMemberNames.some(mem => m.playerBName === mem || m.playerBName?.includes(mem));
        } else {
          isMemberA = m.playerAId === senTeam.id || m.playerAName === senTeam.name || m.playerAName === senTeam.teamName;
          isMemberB = m.playerBId === senTeam.id || m.playerBName === senTeam.name || m.playerBName === senTeam.teamName;
        }

        if (isMemberA || isMemberB) {
          teamMatches.push({ match: m, tournament: t });
        }
      });
    });
  });

  const completedMatches = teamMatches.filter(tm => tm.match.status === MatchStatus.COMPLETED);
  const matchesPlayedCount = completedMatches.length;

  let winsCount = 0;
  let lossesCount = 0;

  completedMatches.forEach(tm => {
    const isDemoOrMock = senTeam.id === "team-1" || senTeam.isMock;
    let isMemberA = false;
    let isMemberB = false;

    if (isDemoOrMock) {
      isMemberA = teamMemberNames.some(mem => tm.match.playerAName === mem || tm.match.playerAName?.includes(mem));
      isMemberB = teamMemberNames.some(mem => tm.match.playerBName === mem || tm.match.playerBName?.includes(mem));
    } else {
      isMemberA = tm.match.playerAId === senTeam.id || tm.match.playerAName === senTeam.name || tm.match.playerAName === senTeam.teamName;
      isMemberB = tm.match.playerBId === senTeam.id || tm.match.playerBName === senTeam.name || tm.match.playerBName === senTeam.teamName;
    }

    if (isMemberA && tm.match.winnerAOrB === 'A') winsCount++;
    else if (isMemberB && tm.match.winnerAOrB === 'B') winsCount++;
    else lossesCount++;
  });

  const winRate = matchesPlayedCount > 0 ? Math.round((winsCount / matchesPlayedCount) * 100) : 0;
  const distinctTournaments = Array.from(new Set(teamMatches.map(tm => tm.tournament.id))).map(tid => 
    tournaments.find(t => t.id === tid)
  ).filter(t => t !== undefined) as Tournament[];

  const tourneysPlayedCount = distinctTournaments.length;

  // -- HANDLERS FOR TEAM CAPTAIN MANAGEMENT MOVED ACTIONS --

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateTeams) return;
    if (!isCaptain) {
      alert("Only the team captain can edit the team profile.");
      return;
    }
    if (!editedName.trim() || !editedTag.trim()) return;
    const updated = {
      ...senTeam,
      name: editedName.trim(),
      tag: editedTag.toUpperCase().trim()
    };
    onUpdateTeams(teams.map(t => t.id === senTeam.id ? updated : t));
    onSystemLog(`Team Settings: Edited profile. Name changed to "${editedName}", Tag changed to "${editedTag.toUpperCase()}".`);
    setIsEditingProfile(false);
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateTeams) return;
    if (!isCaptain) {
      alert("Only the team captain can add members to the roster.");
      return;
    }
    if (!newMemberName.trim()) return;

    // Roster Capacity Check (Max size = teamSize + substituteLimit)
    const t_teamSize = senTeam.teamSize !== undefined ? senTeam.teamSize : 5;
    const t_subLimit = senTeam.substituteLimit !== undefined ? senTeam.substituteLimit : 0;
    const maximumRoster = t_teamSize + t_subLimit;

    const currentPlayers = senTeam.players || [];
    const currentSubs = senTeam.substitutePlayers || [];
    const totalCurrentCount = currentPlayers.length + currentSubs.length;

    if (totalCurrentCount >= maximumRoster) {
      alert(`Team roster is full (maximum ${maximumRoster} players).`);
      return;
    }

    if (senTeam.memberNames.map(m => m.toLowerCase()).includes(newMemberName.trim().toLowerCase())) {
      alert("This member is already registered in the team roster.");
      return;
    }

    const simulatedId = `user-simulated-${Date.now()}`;
    const newPlayerProfile: UserProfile = {
      id: simulatedId,
      name: newMemberName.trim(),
      email: `${newMemberName.trim().toLowerCase().replace(/\s+/g, "")}@bractrac.com`,
      role: UserRole.PLAYER,
      wins: 0,
      losses: 0,
      tournamentsPlayedCount: 0
    };

    let updatedPlayers = [...currentPlayers];
    let updatedSubs = [...currentSubs];
    if (currentPlayers.length < t_teamSize) {
      updatedPlayers.push(newPlayerProfile);
    } else {
      updatedSubs.push(newPlayerProfile);
    }

    const updated = {
      ...senTeam,
      memberNames: [...senTeam.memberNames, newMemberName.trim()],
      players: updatedPlayers,
      substitutePlayers: updatedSubs
    };
    onUpdateTeams(teams.map(t => t.id === senTeam.id ? updated : t));
    onSystemLog(`Roster Management: Added member "${newMemberName.trim()}" to ${senTeam.name} roster.`);
    setNewMemberName("");
  };

  const handleRemoveMember = (name: string) => {
    if (!onUpdateTeams) return;
    if (!isCaptain) {
      alert("Only the team captain can remove members.");
      return;
    }

    const captainPlayer = senTeam.players?.find(p => p.id === senTeam.captainId);
    const captainName = captainPlayer ? captainPlayer.name : (senTeam.captainId === currentUser?.id ? (normalizedUserName || "TenZ") : "");

    if (name.toLowerCase() === captainName.toLowerCase() || name.toLowerCase() === "tenz" || (captainPlayer && name.toLowerCase() === captainPlayer.name.toLowerCase())) {
      alert("Cannot remove the active team captain from the roster.");
      return;
    }

    setConfirmModal({
      isOpen: true,
      title: "Remove Member?",
      description: "Remove this player from the team?",
      confirmText: "Remove Player",
      isDestructive: true,
      onConfirm: () => {
        const filteredMemberNames = senTeam.memberNames.filter(m => m !== name);
        let filteredPlayers = (senTeam.players || []).filter(p => p.name !== name);
        let filteredSubs = (senTeam.substitutePlayers || []).filter(p => p.name !== name);

        const t_teamSize = senTeam.teamSize !== undefined ? senTeam.teamSize : 5;

        // Promote first substitute if we now have room in active players
        if (filteredPlayers.length < t_teamSize && filteredSubs.length > 0) {
          const [promoted, ...remainingSubs] = filteredSubs;
          filteredPlayers = [...filteredPlayers, promoted];
          filteredSubs = remainingSubs;
        }

        if (filteredMemberNames.length === 0) {
          onUpdateTeams(teams.filter(t => t.id !== senTeam.id));
          onSystemLog(`Roster Management: Removed last member "${name}". Team "${senTeam.name}" has been disbanded as it is empty.`);
        } else {
          const updated = {
            ...senTeam,
            memberNames: filteredMemberNames,
            players: filteredPlayers,
            substitutePlayers: filteredSubs
          };
          onUpdateTeams(teams.map(t => t.id === senTeam.id ? updated : t));
          onSystemLog(`Roster Management: Removed member "${name}" from ${senTeam.name} roster.`);
        }
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleTransferCaptaincy = (targetMember: string) => {
    if (!onUpdateTeams) return;
    if (!isCaptain) {
      alert("Only the team captain can transfer captaincy.");
      return;
    }
    setConfirmModal({
      isOpen: true,
      title: "Transfer Team Captaincy?",
      description: `WARNING: Are you sure you want to transfer official team captaincy to ${targetMember}? This will delegate all administrative privileges to them and transition your access to read-only.`,
      confirmText: "Transfer Captaincy",
      isDestructive: false,
      onConfirm: () => {
        let targetPlayer = senTeam.players?.find(p => p.name === targetMember || p.name.includes(targetMember));
        let updatedPlayers = [...(senTeam.players || [])];

        if (!targetPlayer) {
          const simulatedId = `user-simulated-${Date.now()}`;
          targetPlayer = {
            id: simulatedId,
            name: targetMember,
            email: `${targetMember.toLowerCase().replace(/\s+/g, "")}@bractrac.com`,
            role: UserRole.PLAYER,
            wins: 0,
            losses: 0,
            tournamentsPlayedCount: 0
          };
          updatedPlayers.push(targetPlayer);
        }

        const updated = {
          ...senTeam,
          captainId: targetPlayer.id,
          players: updatedPlayers
        };
        onUpdateTeams(teams.map(t => t.id === senTeam.id ? updated : t));
        onSystemLog(`Captain Management: Transferred captain status of ${senTeam.name} to ${targetMember}.`);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        alert(`Captaincy successfully transferred to ${targetMember}. Your management view is now read-only.`);
      }
    });
  };

  const handleDisbandTeam = () => {
    if (!onUpdateTeams) return;
    if (!isCaptain) {
      alert("Only the team captain can disband the team.");
      return;
    }
    setConfirmModal({
      isOpen: true,
      title: "Disband and Delete Team?",
      description: `CRITICAL WARNING: Are you sure you want to disband and permanently delete ${senTeam.name}? This action is irreversible, will void all registered brackets, and cannot be undone.`,
      confirmText: "Disband Team",
      isDestructive: true,
      onConfirm: () => {
        onUpdateTeams(teams.filter(t => t.id !== senTeam.id));
        onSystemLog(`Team Settings: Disbanded team "${senTeam.name}" (${senTeam.tag}).`);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleLeaveTeam = () => {
    if (!onUpdateTeams || !currentUser) return;

    if (isCaptain) {
      if (senTeam.memberNames.length <= 1) {
        setConfirmModal({
          isOpen: true,
          title: "Leave and Delete Team?",
          description: "Are you sure you want to leave this team? Since you are the last member, the team will be permanently deleted.",
          confirmText: "Leave & Disband",
          isDestructive: true,
          onConfirm: () => {
            onUpdateTeams(teams.filter(t => t.id !== senTeam.id));
            onSystemLog(`Roster Management: Captain "${normalizedUserName}" left. Team "${senTeam.name}" has been deleted.`);
            setConfirmModal(prev => ({ ...prev, isOpen: false }));
          }
        });
      } else {
        alert("Transfer captaincy before leaving this team.");
        return;
      }
    } else {
      setConfirmModal({
        isOpen: true,
        title: "Leave Team?",
        description: "Are you sure you want to leave this team?",
        confirmText: "Leave Team",
        isDestructive: true,
        onConfirm: () => {
          const filteredMemberNames = senTeam.memberNames.filter(m => m.toLowerCase() !== normalizedUserName.toLowerCase());
          const filteredPlayers = (senTeam.players || []).filter(p => p.id !== currentUser.id && p.name.toLowerCase() !== normalizedUserName.toLowerCase());

          if (filteredMemberNames.length === 0) {
            onUpdateTeams(teams.filter(t => t.id !== senTeam.id));
            onSystemLog(`Roster Management: Member "${normalizedUserName}" left. Team "${senTeam.name}" has been deleted.`);
          } else {
            const updated = {
              ...senTeam,
              memberNames: filteredMemberNames,
              players: filteredPlayers
            };
            onUpdateTeams(teams.map(t => t.id === senTeam.id ? updated : t));
            onSystemLog(`Roster Management: Member "${normalizedUserName}" left team ${senTeam.name}.`);
          }
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      });
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn" id="team-dashboard-view">
      
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row items-center justify-between p-6 bg-slate-950 rounded-2xl border border-slate-800 gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded bg-blue-600/10 border border-blue-800 text-blue-400 flex items-center justify-center font-black tracking-tight">
            {senTeam.tag}
          </div>
          <div className="text-left">
            <h2 className="text-lg font-bold text-slate-100">{senTeam.name}</h2>
            <p className="text-xs text-slate-400">
              {isCaptain ? "Active Captain Profile" : "Roster Member View"} • Team Code: #{senTeam.id}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {isCaptain ? (
            <span className="text-[10px] uppercase font-mono font-bold bg-blue-950 text-blue-400 border border-blue-900/60 px-2.5 py-1 rounded-md flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              <span>Role: Team Captain</span>
            </span>
          ) : (
            <span className="text-[10px] uppercase font-mono font-bold bg-slate-900 text-slate-400 border border-slate-800 px-2.5 py-1 rounded-md">
              Role: Member
            </span>
          )}
        </div>
      </div>

      {/* 2. Stats Deck */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 text-left">
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold block">
            Tournaments
          </span>
          <p className="text-xl font-extrabold text-slate-100 mt-1">{tourneysPlayedCount}</p>
        </div>
        <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 text-left">
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold block">
            Matches Played
          </span>
          <p className="text-xl font-extrabold text-slate-100 mt-1">{matchesPlayedCount}</p>
        </div>
        <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 text-left">
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold block">
            Wins
          </span>
          <p className="text-xl font-extrabold text-emerald-400 mt-1">{winsCount}</p>
        </div>
        <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 text-left">
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold block">
            Losses
          </span>
          <p className="text-xl font-extrabold text-red-400 mt-1">{lossesCount}</p>
        </div>
        <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 text-left col-span-2 md:col-span-1">
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold block">
            Win Rate
          </span>
          <p className="text-xl font-extrabold text-blue-400 mt-1">{winRate}%</p>
        </div>
      </div>

      {/* 3. Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* LEFT PANEL: Profile Settings & Team Controls */}
        <div className="space-y-6 lg:col-span-1">
          {/* Team Profile Settings (MOVED TO TEAM CAPTAIN) */}
          <div className="border border-slate-800 bg-slate-950/30 p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-900 pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-300 flex items-center gap-1.5">
                <Settings className="h-4 w-4 text-slate-400" />
                <span>Team Profile</span>
              </h3>
              {isCaptain && !isEditingProfile && (
                <button
                  onClick={() => setIsEditingProfile(true)}
                  className="text-[10px] font-mono font-bold text-blue-400 hover:text-white transition"
                  type="button"
                >
                  Edit Profile
                </button>
              )}
            </div>

            {isEditingProfile ? (
              <form onSubmit={handleSaveProfile} className="space-y-4 text-left">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-slate-500 uppercase">Team Name</label>
                  <input
                    type="text"
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-slate-500 uppercase">Short Tag</label>
                  <input
                    type="text"
                    value={editedTag}
                    onChange={(e) => setEditedTag(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white uppercase"
                    maxLength={4}
                    required
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold py-1.5 rounded-lg transition flex items-center justify-center gap-1.5"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditedName(senTeam.name);
                      setEditedTag(senTeam.tag);
                      setIsEditingProfile(false);
                    }}
                    className="px-3 bg-slate-900 hover:bg-slate-800 text-slate-400 border border-slate-800 text-xs py-1.5 rounded-lg transition"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3.5 text-left">
                <div>
                  <span className="text-[9px] font-mono text-slate-500 uppercase">Team Profile Name</span>
                  <p className="text-sm font-bold text-slate-200">{senTeam.name}</p>
                </div>
                <div>
                  <span className="text-[9px] font-mono text-slate-500 uppercase">Roster Initials Tag</span>
                  <p className="text-xs font-mono font-bold text-blue-400">{senTeam.tag}</p>
                </div>
                <div>
                  <span className="text-[9px] font-mono text-slate-500 uppercase">Privileges Status</span>
                  <p className="text-[10px] text-slate-400 leading-normal">
                    {isCaptain 
                      ? "You are the verified creator/captain. Roster modifications, transfers, and profiles are active." 
                      : "Read-only access. Only the designated team captain can edit profile or roster."}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Team Settings / Disband / Leave */}
          <div className="border border-slate-800/60 bg-red-950/5 p-5 rounded-2xl space-y-3 text-left">
            <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-red-400 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4" />
              <span>Critical Settings</span>
            </h3>
            {isCaptain ? (
              <>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Disbanding will completely remove the team tag from all active platform databases. Roster spots will be vacated.
                </p>
                <div className="space-y-2">
                  <button
                    onClick={handleDisbandTeam}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 border border-red-900/30 bg-red-950/20 text-red-400 hover:bg-red-950/40 hover:text-red-300 rounded-xl text-xs font-bold transition duration-150 cursor-pointer"
                    id="btn-disband-team"
                    type="button"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Disband Team Profile</span>
                  </button>
                  <button
                    onClick={handleLeaveTeam}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 border border-slate-800 bg-slate-900/50 text-slate-300 hover:bg-slate-800 rounded-xl text-xs font-bold transition duration-150 cursor-pointer"
                    id="btn-leave-team"
                    type="button"
                  >
                    <span>Leave Team</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Leaving will remove you from this team's roster immediately. You can join or create another team afterward.
                </p>
                <button
                  onClick={handleLeaveTeam}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 border border-red-900/30 bg-red-950/20 text-red-400 hover:bg-red-950/40 hover:text-red-300 rounded-xl text-xs font-bold transition duration-150 cursor-pointer"
                  id="btn-leave-team"
                  type="button"
                >
                  <span>Leave Team</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* CENTER PANEL: Team Roster & Captain Management */}
        <div className="space-y-6 lg:col-span-1">
          {/* Team Roster Management */}
          <div className="border border-slate-800 bg-slate-900/20 p-5 rounded-2xl space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-300 flex items-center gap-1.5 border-b border-slate-900 pb-2.5">
              <Users className="h-4 w-4 text-blue-400" />
              <span>Roster Management ({teamMemberNames.length})</span>
            </h3>

            {/* Roster counts */}
            {(() => {
              const t_teamSize = senTeam.teamSize !== undefined ? senTeam.teamSize : 5;
              const t_subLimit = senTeam.substituteLimit !== undefined ? senTeam.substituteLimit : 0;
              const activeCount = (senTeam.players || []).length;
              const subCount = (senTeam.substitutePlayers || []).length;

              return (
                <div className="grid grid-cols-2 gap-2 text-center bg-slate-950/20 border border-slate-850 p-2 rounded-xl text-[11px] font-mono">
                  <div className="space-y-0.5">
                    <span className="text-slate-400 uppercase text-[9px] tracking-wider block">Players</span>
                    <strong className="text-blue-400">{activeCount} / {t_teamSize}</strong>
                  </div>
                  <div className="space-y-0.5 border-l border-slate-850">
                    <span className="text-slate-400 uppercase text-[9px] tracking-wider block">Substitutes</span>
                    <strong className="text-indigo-400">{subCount} / {t_subLimit}</strong>
                  </div>
                </div>
              );
            })()}

            {/* Roster List */}
            <div className="space-y-2">
              {teamMemberNames.map((memName, idx) => {
                const isFounder = senTeam.founderName ? (memName === senTeam.founderName) : (idx === 0);
                
                const captainPlayer = senTeam.players?.find(p => p.id === senTeam.captainId);
                const captainName = captainPlayer ? captainPlayer.name : (senTeam.captainId === currentUser?.id ? (normalizedUserName || "TenZ") : "");
                const isMemCaptain = (memName === captainName) || 
                  (memName === "TenZ" && captainName.includes("TenZ")) ||
                  (captainName === "TenZ" && memName.includes("TenZ")) ||
                  (captainName.includes(memName) && memName.length > 2) || 
                  (memName.includes(captainName) && captainName.length > 2);

                return (
                  <div key={idx} className="flex items-center justify-between bg-slate-950/40 border border-slate-850 p-2.5 rounded-xl text-left">
                    <div className="flex items-center gap-2.5">
                      <div className="h-6 w-6 rounded bg-slate-800 font-mono text-[10px] text-slate-300 font-bold flex items-center justify-center">
                        M
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-200 flex items-center gap-1.5 flex-wrap">
                          <span>{memName}</span>
                          {isFounder && (
                            <span className="text-[9px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded">
                              Founder
                            </span>
                          )}
                          {isMemCaptain && (
                            <span className="text-[9px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded">
                              👑 Captain
                            </span>
                          )}
                          {(() => {
                            const isSub = (senTeam.substitutePlayers || []).some(p => p.name === memName);
                            if (isSub) {
                              return (
                                <span className="text-[9px] font-mono bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1.5 py-0.5 rounded">
                                  Substitute
                                </span>
                              );
                            } else if (!isMemCaptain && !isFounder) {
                              return (
                                <span className="text-[9px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                                  Starting
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Captain management controls: can transfer captaincy to other members */}
                      {isCaptain && !isMemCaptain && (
                        <>
                          <button
                            onClick={() => handleTransferCaptaincy(memName)}
                            title="Transfer Captaincy"
                            className="p-1 text-slate-500 hover:text-blue-400 hover:bg-blue-950/20 rounded transition"
                            type="button"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleRemoveMember(memName)}
                            title="Remove from Roster"
                            className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-950/20 rounded transition"
                            type="button"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add Member Form (only for Captain) */}
            {isCaptain && (
              <div className="pt-4 border-t border-slate-900 space-y-4">
                <div className="flex justify-between items-center">
                  <p className="text-[10px] font-mono font-bold text-slate-500 uppercase text-left">Roster Operations</p>
                  <button
                    type="button"
                    onClick={() => setIsInviteModalOpen(true)}
                    className="px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white text-[10px] font-black rounded-lg transition flex items-center gap-1 cursor-pointer"
                    id="btn-trigger-roster-invite-modal"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Invite Verified Player</span>
                  </button>
                </div>

                <form onSubmit={handleAddMember} className="space-y-2">
                  <p className="text-[9px] font-mono font-bold text-slate-500 uppercase text-left">Quick Recruit (Simulated)</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. Shroud"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-850 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 transition"
                      required
                    />
                    <button
                      type="submit"
                      className="px-3 bg-slate-800 hover:bg-slate-700 border border-slate-750 text-white rounded-xl transition flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Match Logs History */}
        <div className="space-y-6 lg:col-span-1">
          <div className="border border-slate-800 bg-slate-900/20 p-5 rounded-2xl space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-300 flex items-center gap-1.5 border-b border-slate-900 pb-2.5">
              <Trophy className="h-4 w-4 text-blue-400" />
              <span>Recent Matches Logs</span>
            </h3>

            <div className="space-y-3">
              {completedMatches.slice(0, 5).map((tm, idx) => {
                const isDemoOrMock = senTeam.id === "team-1" || senTeam.isMock;
                const isA = isDemoOrMock 
                  ? teamMemberNames.some(m => tm.match.playerAName === m || tm.match.playerAName?.includes(m))
                  : (tm.match.playerAId === senTeam.id || tm.match.playerAName === senTeam.name || tm.match.playerAName === senTeam.teamName);
                const isWin = isA ? tm.match.winnerAOrB === 'A' : tm.match.winnerAOrB === 'B';

                return (
                  <div key={tm.match.id || idx} className="p-3 bg-slate-950 border border-slate-850/60 rounded-xl flex items-center justify-between text-left">
                    <div>
                      <span className="text-[9px] font-mono text-slate-500 uppercase">
                        {tm.tournament.name} • {tm.match.roundName}
                      </span>
                      <p className="text-xs font-semibold text-slate-300 mt-1 flex items-center gap-1.5">
                        <span className={isA ? "text-slate-100 font-bold" : ""}>{tm.match.playerAName}</span>
                        <span className="text-slate-500">vs</span>
                        <span className={!isA ? "text-slate-100 font-bold" : ""}>{tm.match.playerBName}</span>
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs font-mono font-bold text-slate-200">{tm.match.scoreA} - {tm.match.scoreB}</p>
                      <span className={`text-[9px] font-bold font-mono px-1.5 py-0.5 rounded ${
                        isWin ? "bg-emerald-950/20 text-emerald-400" : "bg-red-950/30 text-red-400"
                      }`}>
                        {isWin ? "WIN" : "LOSS"}
                      </span>
                    </div>
                  </div>
                );
              })}

              {completedMatches.length === 0 && (
                <div className="text-center py-10 px-4 border border-slate-900 bg-slate-950/20 rounded-2xl flex flex-col items-center justify-center gap-3" id="team-matches-empty">
                  <div className="h-10 w-10 rounded-xl bg-slate-900 border border-slate-800 text-slate-500 flex items-center justify-center">
                    <Trophy className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-300 font-sans">No matches played yet</h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5 max-w-xs mx-auto leading-relaxed">
                      Matches will appear here as soon as your team enters a tournament and begins playing fixtures.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* Reusable Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        description={confirmModal.description}
        confirmText={confirmModal.confirmText}
        isDestructive={confirmModal.isDestructive}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />

      {/* Roster Invitation Modal */}
      {isInviteModalOpen && senTeam && (
        <InvitePlayerModal
          isOpen={isInviteModalOpen}
          onClose={() => setIsInviteModalOpen(false)}
          teamId={senTeam.id}
          teamName={senTeam.name}
          captainId={currentUser?.id || ""}
          captainName={normalizedUserName || "Captain"}
          onSystemLog={onSystemLog}
          onInvitationSent={() => setInviteTrigger(prev => prev + 1)}
        />
      )}
    </div>
  );
};
