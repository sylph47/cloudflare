/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import QRCode from "qrcode";
import { Tournament, Match, TournamentStatus, TournamentFormat, Participant, MatchStatus, UserRole } from "../types";
import { formatPlacementLabel, TournamentStandingsTab } from "./TournamentStandingsTab";
import { TournamentEngineFactory, getFinalPlacements } from "../utils/tournamentEngine";
import { MatchDetailsModal } from "./MatchDetailsModal";
import { compileTournamentAnalytics } from "../utils/analyticsEngine";
import { checkAndCloseRegistration } from "../utils/lifecycleService";
import { getTournamentMetrics } from "../utils/tournamentMetrics";
import { tournamentService } from "../services/api/tournament.service";
import { matchService } from "../services/api/match.service";
import { isBackendTournament, isShowcaseReadOnlyBlocked, hasTournamentOrganizerAccess } from "../demo/showcaseManager";
import html2canvas from "html2canvas";
import { BracketView } from "./BracketView";
import { 
  ArrowLeft, Share2, Copy, Check, QrCode, Calendar, Users, 
  Trophy, Activity, Clock, Search, Filter, Play, Award, 
  BarChart3, ChevronRight, Info, ShieldCheck, ShieldAlert,
  Download, FileDown, ExternalLink, RefreshCw
} from "lucide-react";

interface PublicTournamentPageProps {
  tournament: Tournament;
  onBack: () => void;
  onMatchClick?: (match: Match) => void;
  onViewProfile?: (id: string, type: 'player' | 'team', nameFallback?: string) => void;
  onLoginClick?: () => void;
  currentUser?: any;
  teams?: any[];
  onUpdateTournament?: (updated: Tournament) => void;
  onSystemLog?: (text: string) => void;
  onManageTournament?: () => void;
}

export const PublicTournamentPage: React.FC<PublicTournamentPageProps> = ({
  tournament,
  onBack,
  onMatchClick,
  onViewProfile,
  onLoginClick,
  currentUser,
  teams,
  onUpdateTournament,
  onSystemLog,
  onManageTournament
}) => {
  const [activeTab, setActiveTab] = React.useState<"overview" | "bracket" | "standings" | "participants" | "matches" | "rules">("overview");
  const [copied, setCopied] = React.useState(false);
  const [showQr, setShowQr] = React.useState(false);
  const [selectedMatch, setSelectedMatch] = React.useState<Match | null>(null);

  // Join Tournament States
  const [selectedTeamToRegisterId, setSelectedTeamToRegisterId] = React.useState<string>("");
  const [inputInviteCode, setInputInviteCode] = React.useState("");

  const userCaptainedTeams = React.useMemo(() => {
    return teams ? teams.filter(t => t.captainId === currentUser?.id) : [];
  }, [teams, currentUser]);

  React.useEffect(() => {
    if (userCaptainedTeams.length > 0 && !selectedTeamToRegisterId) {
      setSelectedTeamToRegisterId(userCaptainedTeams[0].id);
    }
  }, [userCaptainedTeams, selectedTeamToRegisterId]);

  React.useEffect(() => {
    if (onUpdateTournament) {
      const { updated, tournament: updatedT } = checkAndCloseRegistration(tournament);
      if (updated) {
        onUpdateTournament(updatedT);
      }
    }
  }, [tournament, onUpdateTournament]);

  const handlePlayerSelfJoin = (enteredCode?: string) => {
    if (!currentUser) return;
    if (!onUpdateTournament) return;
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }

    const { updated: isClosedNow, tournament: latestT } = checkAndCloseRegistration(tournament);
    if (isClosedNow) {
      onUpdateTournament(latestT);
      alert("Registration is currently closed!");
      return;
    }

    if (!tournament.isRegistrationOpen) {
      alert("Registration is currently closed!");
      return;
    }
    const hasBrackets = !!(tournament.rounds && tournament.rounds.length > 0) || !!(tournament.playoffRounds && tournament.playoffRounds.length > 0);
    if (hasBrackets) {
      alert("Registration is closed as brackets have already been generated.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Registration is not allowed for live or completed tournaments!");
      return;
    }
    if (tournament.isArchived) {
      alert("Registration is not allowed for archived tournaments!");
      return;
    }

    // Check private invite code
    if (tournament.registrationType === 'private') {
      const codeToVerify = enteredCode || inputInviteCode;
      if (codeToVerify.trim().toUpperCase() !== (tournament.inviteCode || "").trim().toUpperCase()) {
        alert("Invalid invite code! Please check your code and try again.");
        return;
      }
    }

    const { approvedRegistrations: approvedCount, capacity } = getTournamentMetrics(tournament);
    const isFull = approvedCount >= capacity;

    if (isFull) {
      alert("Roster is full!");
      return;
    }

    if (currentUser.role === UserRole.ORGANIZER && currentUser.email?.toLowerCase() !== 'abcd@gmail.com') {
      alert("Tournament organizers are not permitted to register as competitors.");
      return;
    }

    const isAssignedReferee = ((tournament as any).officials || []).some((o: any) => o.userId === currentUser.id || o.id === currentUser.id) ||
      ((tournament as any).matchOfficials || []).some((o: any) => o.userId === currentUser.id || o.id === currentUser.id);
    if (isAssignedReferee) {
      alert("Officials assigned to this tournament cannot register as competitors.");
      return;
    }

    const standardName = currentUser.name;
    const isAlreadyRegisteredIndiv = tournament.participants.some(p => p.id === currentUser.id);
    const isAlreadyRegisteredInTeam = tournament.participants.some(p => p.players?.some(pl => pl.id === currentUser.id));

    if (isAlreadyRegisteredIndiv || isAlreadyRegisteredInTeam) {
      alert("You are already registered in this tournament!");
      return;
    }

    // Determine registration status
    let status: 'Pending' | 'Approved' | 'Rejected' = 'Pending';
    let approved = false;

    if (tournament.registrationType === 'approval') {
      status = 'Pending';
      approved = false;
    } else {
      status = 'Approved';
      approved = true;
    }

    const selfPart: Participant = {
      id: currentUser.id,
      userId: currentUser.id,
      name: standardName,
      displayName: standardName,
      username: currentUser.username || currentUser.name,
      email: currentUser.email,
      mobileNumber: currentUser.mobileNumber,
      registrationApproved: approved,
      registrationStatus: status,
      approvalStatus: approved ? 'approved' : 'pending',
      registeredAt: new Date().toISOString(),
      checkedIn: false,
      checkInStatus: 'none'
    };

    const updated = {
      ...tournament,
      participants: [...tournament.participants, selfPart]
    };

    if (isBackendTournament(tournament, currentUser)) {
      tournamentService.registerPlayer(tournament.id).catch((err: any) => {
        console.warn("[PublicTournamentPage] Backend registerPlayer notice:", err?.message);
      });
    }

    onUpdateTournament(updated);
    if (onSystemLog) {
      onSystemLog(`Player "${standardName}" registered for "${tournament.name}" (Status: ${status}).`);
    }
    setInputInviteCode("");
  };

  const handleTeamSelfJoin = (teamId: string, enteredCode?: string) => {
    if (!currentUser) return;
    if (!onUpdateTournament) return;
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }

    const { updated: isClosedNow, tournament: latestT } = checkAndCloseRegistration(tournament);
    if (isClosedNow) {
      onUpdateTournament(latestT);
      alert("Registration is currently closed!");
      return;
    }

    if (!tournament.isRegistrationOpen) {
      alert("Registration is currently closed!");
      return;
    }
    const hasBrackets = !!(tournament.rounds && tournament.rounds.length > 0) || !!(tournament.playoffRounds && tournament.playoffRounds.length > 0);
    if (hasBrackets) {
      alert("Registration is closed as brackets have already been generated.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Registration is not allowed for live or completed tournaments!");
      return;
    }
    if (tournament.isArchived) {
      alert("Registration is not allowed for archived tournaments!");
      return;
    }

    if (currentUser.role === UserRole.ORGANIZER && currentUser.email?.toLowerCase() !== 'abcd@gmail.com') {
      alert("Tournament organizers are not permitted to register competitor teams.");
      return;
    }

    const team = teams?.find(t => t.id === teamId);
    if (!team) {
      alert("Selected team not found!");
      return;
    }

    // Check private invite code
    if (tournament.registrationType === 'private') {
      const codeToVerify = enteredCode || inputInviteCode;
      if (codeToVerify.trim().toUpperCase() !== (tournament.inviteCode || "").trim().toUpperCase()) {
        alert("Invalid invite code! Please check your code and try again.");
        return;
      }
    }

    const { approvedRegistrations: approvedCount, capacity } = getTournamentMetrics(tournament);
    const isFull = approvedCount >= capacity;

    if (isFull) {
      alert("Roster is full!");
      return;
    }

    const isAlreadyRegistered = tournament.participants.some(p => p.id === team.id || p.name === team.teamName);
    if (isAlreadyRegistered) {
      alert("This team is already registered for this tournament!");
      return;
    }

    // Validate roster size limit
    const t_teamSize = tournament.teamSize !== undefined ? tournament.teamSize : 5;
    const t_subLimit = tournament.substituteLimit !== undefined ? tournament.substituteLimit : 0;
    const maximumRoster = t_teamSize + t_subLimit;
    const totalTeamRoster = (team.players || []).length + (team.substitutePlayers || []).length;
    if (totalTeamRoster > maximumRoster) {
      alert(`Cannot register team: Team roster size (${totalTeamRoster}) exceeds the tournament's maximum allowed roster size (${maximumRoster}). Please adjust your team roster on your team's dashboard.`);
      return;
    }

    // Validate that no players in this team are already registered in this tournament
    const teamPlayers = team.players || [];
    for (const tp of teamPlayers) {
      const inIndiv = tournament.participants.some(p => p.id === tp.id);
      const inTeam = tournament.participants.some(p => p.players?.some(pl => pl.id === tp.id));
      if (inIndiv || inTeam) {
        alert(`Cannot register team: Member "${tp.name}" is already registered in this tournament.`);
        return;
      }
      const isOfficial = (((tournament as any).officials || []).some((o: any) => o.userId === tp.id || o.id === tp.id)) ||
        (((tournament as any).matchOfficials || []).some((o: any) => o.userId === tp.id || o.id === tp.id));
      if (isOfficial) {
        alert(`Cannot register team: Member "${tp.name}" is assigned as an official for this tournament.`);
        return;
      }
    }

    // Determine registration status
    let status: 'Pending' | 'Approved' | 'Rejected' = 'Pending';
    let approved = false;

    if (tournament.registrationType === 'approval') {
      status = 'Pending';
      approved = false;
    } else {
      status = 'Approved';
      approved = true;
    }

    const selfPart: Participant = {
      id: team.id,
      userId: currentUser.id,
      name: team.teamName,
      displayName: team.teamName,
      username: currentUser.username || currentUser.name,
      email: currentUser.email,
      mobileNumber: currentUser.mobileNumber,
      registrationApproved: approved,
      registrationStatus: status,
      approvalStatus: approved ? 'approved' : 'pending',
      registeredAt: new Date().toISOString(),
      checkedIn: false,
      checkInStatus: 'none',
      players: team.players || [],
      substitutePlayers: team.substitutePlayers || [],
      captainId: team.captainId
    };

    const updated = {
      ...tournament,
      participants: [...tournament.participants, selfPart]
    };

    if (isBackendTournament(tournament, currentUser)) {
      tournamentService.registerTeam(tournament.id, team.id).catch((err: any) => {
        console.warn("[PublicTournamentPage] Backend registerTeam notice:", err?.message);
      });
    }

    onUpdateTournament(updated);
    if (onSystemLog) {
      onSystemLog(`Team "${team.teamName}" registered for "${tournament.name}" (Status: ${status}).`);
    }
    setInputInviteCode("");
  };

  // Match Center Filter States
  const [matchSearch, setMatchSearch] = React.useState("");
  const [matchStatusFilter, setMatchStatusFilter] = React.useState<string>("all");
  const [matchRoundFilter, setMatchRoundFilter] = React.useState<string>("all");
  const [matchSortOrder, setMatchSortOrder] = React.useState<"round-asc" | "round-desc" | "status">("round-asc");

  // Gather all matches
  const allMatches = React.useMemo(() => {
    const list: Match[] = [];
    if (tournament.rounds) {
      tournament.rounds.forEach(r => list.push(...(r.matches || [])));
    }
    if (tournament.playoffRounds) {
      tournament.playoffRounds.forEach(r => list.push(...(r.matches || [])));
    }
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) {
          g.rounds.forEach(r => list.push(...(r.matches || [])));
        }
      });
    }
    return list;
  }, [tournament]);

  // Unique rounds list for match filter
  const roundNames = React.useMemo(() => {
    const roundsSet = new Set<string>();
    allMatches.forEach(m => {
      if (m.roundName) roundsSet.add(m.roundName);
    });
    return Array.from(roundsSet);
  }, [allMatches]);

  // Leaders Standings Calculation
  const leaders = React.useMemo(() => {
    try {
      const standings = getFinalPlacements(tournament);
      return standings.map(st => {
        const p = tournament.participants.find(part => part.id === st.participantId);
        return {
          id: st.participantId,
          name: st.name || p?.name || "Unknown Competitor",
          wins: st.wins || 0,
          played: st.played !== undefined ? st.played : (st.wins + (st.losses || 0) + (st.ties || 0)),
          matchPoints: st.matchPoints,
          buchholz: st.buchholz,
          opponentMatchWinPercentage: st.opponentMatchWinPercentage,
          rank: st.rank,
          placementLabel: st.placementLabel
        };
      });
    } catch (err) {
      console.error("Failed to fetch standings for leaders calculation:", err);
      return [];
    }
  }, [tournament]);

  // Share URL Generator
  const shareUrl = React.useMemo(() => {
    const base = window.location.origin + window.location.pathname;
    return `${base}?tournamentId=${tournament.id}`;
  }, [tournament.id]);

  const [qrType, setQrType] = React.useState<"tournament" | "registration">("tournament");
  const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string>("");
  const [isGeneratingPoster, setIsGeneratingPoster] = React.useState(false);
  const [shareCopied, setShareCopied] = React.useState(false);

  React.useEffect(() => {
    const targetUrl = qrType === "tournament" ? shareUrl : `${shareUrl}&register=true`;
    QRCode.toDataURL(targetUrl, { 
      width: 300, 
      margin: 1, 
      color: { dark: "#0f172a", light: "#ffffff" } 
    })
      .then(url => setQrCodeDataUrl(url))
      .catch(err => console.error("QR Code Generation failed", err));
  }, [qrType, shareUrl]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareApi = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: tournament.name,
          text: `Spectate the ${tournament.name} tournament on BracTrac!`,
          url: shareUrl
        });
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.error("Web Share API failed:", err);
          handleCopyLink();
        }
      }
    } else {
      handleCopyLink();
    }
  };

  const downloadQrCode = () => {
    if (!qrCodeDataUrl) return;
    const link = document.createElement("a");
    link.download = `${tournament.name.toLowerCase().replace(/\s+/g, "-")}-${qrType}-qr.png`;
    link.href = qrCodeDataUrl;
    link.click();
  };

  const downloadPoster = async () => {
    setIsGeneratingPoster(true);
    const element = document.getElementById("tournament-public-poster-container");
    if (!element) {
      setIsGeneratingPoster(false);
      return;
    }
    
    try {
      element.classList.remove("hidden");
      element.classList.add("block");
      
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#090d16",
        logging: false
      });
      
      element.classList.remove("block");
      element.classList.add("hidden");
      
      const link = document.createElement("a");
      link.download = `${tournament.name.toLowerCase().replace(/\s+/g, "-")}-arena-poster.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (err) {
      console.error("Failed to generate poster:", err);
      alert("Failed to render high-res poster. Please try again.");
    } finally {
      setIsGeneratingPoster(false);
    }
  };

  // Filtered & Sorted Matches for Match Center
  const filteredMatches = React.useMemo(() => {
    let result = [...allMatches];

    // Search filter (player/team names)
    if (matchSearch.trim()) {
      const q = matchSearch.toLowerCase();
      result = result.filter(m => 
        (m.playerAName && m.playerAName.toLowerCase().includes(q)) ||
        (m.playerBName && m.playerBName.toLowerCase().includes(q))
      );
    }

    // Status filter
    if (matchStatusFilter !== "all") {
      result = result.filter(m => m.status === matchStatusFilter);
    }

    // Round filter
    if (matchRoundFilter !== "all") {
      result = result.filter(m => m.roundName === matchRoundFilter);
    }

    // Sort Order
    if (matchSortOrder === "round-asc") {
      result.sort((a, b) => a.roundNumber - b.roundNumber || a.matchIndex - b.matchIndex);
    } else if (matchSortOrder === "round-desc") {
      result.sort((a, b) => b.roundNumber - a.roundNumber || b.matchIndex - a.matchIndex);
    } else if (matchSortOrder === "status") {
      const order = { [MatchStatus.LIVE]: 0, [MatchStatus.SCHEDULED]: 1, [MatchStatus.COMPLETED]: 2 };
      result.sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
    }

    return result;
  }, [allMatches, matchSearch, matchStatusFilter, matchRoundFilter, matchSortOrder]);

  // Public statistics
  const stats = React.useMemo(() => {
    const totalParts = getTournamentMetrics(tournament).totalRegistrations;
    const totalM = allMatches.length;
    const completedM = allMatches.filter(m => m.status === MatchStatus.COMPLETED).length;
    const remainingM = totalM - completedM;
    const completionRate = totalM > 0 ? Math.round((completedM / totalM) * 100) : 0;
    
    // Average tournament duration helper
    const dateParsed = Date.parse(tournament.startDate);
    const durationStr = isNaN(dateParsed) ? "To be scheduled" : new Date(dateParsed).toLocaleDateString();

    return { totalParts, totalM, completedM, remainingM, completionRate, durationStr };
  }, [tournament, allMatches]);

  const champion = tournament.championId 
    ? tournament.participants.find(p => p.id === tournament.championId) 
    : null;

  const runnerUp = tournament.runnerUpId 
    ? tournament.participants.find(p => p.id === tournament.runnerUpId) 
    : null;

  const activeMatchesCount = allMatches.filter(m => m.status === MatchStatus.LIVE).length;

  // Compile full public statistics using our core engine (Rebuild on-the-fly)
  const pubAnalytics = React.useMemo(() => {
    return compileTournamentAnalytics(tournament, []);
  }, [tournament]);

  const currentRoundName = React.useMemo(() => {
    const liveRound = pubAnalytics.rounds.find(r => r.status === "Live");
    if (liveRound) return liveRound.name;
    const completedRounds = pubAnalytics.rounds.filter(r => r.status === "Completed");
    if (completedRounds.length > 0) {
      return completedRounds[completedRounds.length - 1].name;
    }
    return pubAnalytics.rounds.length > 0 ? pubAnalytics.rounds[0].name : "Not Started";
  }, [pubAnalytics]);

  const champObj = React.useMemo(() => {
    return tournament.championId 
      ? tournament.participants.find(p => p.id === tournament.championId) 
      : null;
  }, [tournament]);

  const runnerUpObj = React.useMemo(() => {
    return tournament.runnerUpId 
      ? tournament.participants.find(p => p.id === tournament.runnerUpId) 
      : null;
  }, [tournament]);

  return (
    <div className="space-y-6 text-left animate-fadeIn" id="public-tournament-spectator-root">
      
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 px-1 -mb-2" id="spectator-breadcrumbs">
        <button 
          onClick={onBack}
          className="hover:text-amber-400 transition cursor-pointer font-semibold uppercase tracking-wider text-[10px]"
        >
          Public Hub
        </button>
        <span className="text-slate-500">/</span>
        <button 
          onClick={() => setActiveTab('overview')}
          className={`hover:text-amber-400 transition cursor-pointer font-bold ${activeTab === 'overview' ? 'text-slate-300' : ''}`}
          title={tournament.name}
        >
          {tournament.name.length > 20 ? tournament.name.slice(0, 20) + "..." : tournament.name}
        </button>
        {activeTab !== 'overview' && (
          <>
            <span className="text-slate-500">/</span>
            <span className="text-amber-500 font-bold capitalize">{activeTab}</span>
          </>
        )}
      </div>

      {/* 1. SPECTATOR ACTION & NAV BAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-b border-slate-800" id="spectator-navigation-header">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-200 border border-slate-800 rounded-xl transition cursor-pointer"
          id="btn-spectator-back-hub"
        >
          <ArrowLeft className="w-4 h-4" />
          Public Hub
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {/* Share button */}
          <button
            onClick={handleShareApi}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/10 hover:bg-blue-600/20 text-xs font-bold text-blue-400 border border-blue-500/20 rounded-xl transition cursor-pointer"
            id="btn-spectator-share"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            {copied ? "Copied Link!" : "Share Link"}
          </button>

          {/* Download Poster button */}
          <button
            onClick={downloadPoster}
            disabled={isGeneratingPoster}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600/10 hover:bg-purple-600/20 text-xs font-bold text-purple-400 border border-purple-500/20 rounded-xl transition cursor-pointer disabled:opacity-50"
            id="btn-spectator-poster"
            title="Download high-resolution tournament summary poster"
          >
            {isGeneratingPoster ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Rendering...
              </>
            ) : (
              <>
                <FileDown className="w-3.5 h-3.5" />
                Download Poster
              </>
            )}
          </button>

          {/* QR panel toggle button */}
          <button
            onClick={() => setShowQr(!showQr)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border rounded-xl transition cursor-pointer ${
              showQr 
                ? "bg-blue-700 border-blue-600 text-white hover:bg-blue-800" 
                : "bg-slate-800 hover:bg-slate-700 border-slate-750 text-slate-300"
            }`}
            id="btn-spectator-qr"
            title="Open real QR Code sharing dashboard"
          >
            <QrCode className="w-3.5 h-3.5" />
            QR Code
          </button>
        </div>
      </div>

      {/* Real QR Code Sharing Dashboard */}
      {showQr && (
        <div className="p-5 border border-slate-850 bg-slate-950 p-6 rounded-2xl flex flex-col items-center justify-center text-center space-y-4 max-w-sm mx-auto animate-fadeIn shadow-2xl" id="qr-code-spectator-box">
          <div className="flex rounded-lg bg-slate-900 p-0.5 border border-slate-800 w-full">
            <button
              onClick={() => setQrType("tournament")}
              className={`flex-1 py-1 text-[10px] font-bold rounded-md transition ${
                qrType === "tournament" ? "bg-blue-700 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
              type="button"
            >
              Tournament Page
            </button>
            <button
              onClick={() => setQrType("registration")}
              className={`flex-1 py-1 text-[10px] font-bold rounded-md transition ${
                qrType === "registration" ? "bg-blue-700 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
              type="button"
            >
              Registration Page
            </button>
          </div>

          <div className="bg-white p-3.5 rounded-2xl border border-slate-800 shadow-lg relative group">
            {qrCodeDataUrl ? (
              <img 
                src={qrCodeDataUrl} 
                alt={`${qrType} QR Code`} 
                className="w-36 h-36 mx-auto rounded-lg"
              />
            ) : (
              <div className="w-36 h-36 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <p className="text-slate-200 font-bold text-xs uppercase tracking-wider font-mono">
              {qrType === "tournament" ? "Spectator Board Link" : "Join & Register Link"}
            </p>
            <p className="text-[10px] text-slate-500 font-sans max-w-xs leading-relaxed">
              Scan this code to instantly view brackets and live scores, or register directly from any mobile device.
            </p>
          </div>

          <div className="flex gap-2 w-full justify-center">
            <button
              onClick={downloadQrCode}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-[10px] font-bold text-white rounded-lg transition cursor-pointer"
              type="button"
            >
              <Download className="w-3 h-3" />
              Download QR (PNG)
            </button>
            <button
              onClick={() => setShowQr(false)}
              className="px-3 py-1.5 border border-slate-800 hover:bg-slate-900 text-[10px] font-bold text-slate-400 hover:text-slate-200 rounded-lg transition"
              type="button"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 2. TOURNAMENT MAIN HERO METADATA CARD */}
      <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl space-y-4 shadow-xl relative overflow-hidden" id="spectator-hero-banner">
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl pointer-events-none" />

        {/* Status line */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 pb-3">
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
              tournament.status === TournamentStatus.LIVE 
                ? "bg-emerald-900/30 text-emerald-400 border border-emerald-800/40" 
                : tournament.status === TournamentStatus.COMPLETED 
                ? "bg-indigo-900/30 text-indigo-400 border border-indigo-800/40" 
                : "bg-amber-900/20 text-amber-300 border border-amber-800/30"
            }`}>
              {tournament.status === TournamentStatus.LIVE ? "Live Tournament" : tournament.status}
            </span>

            <span className="flex items-center gap-1 px-2.5 py-0.5 bg-slate-900 text-slate-400 border border-slate-800 rounded-full text-[10px]">
              <Info className="w-3 h-3 text-slate-500" />
              Public View
            </span>
          </div>
        </div>

        {/* Custom Tournament Banner */}
        {tournament.bannerUrl && (
          <div className="w-full h-44 overflow-hidden rounded-xl border border-slate-900 shadow-inner relative animate-fadeIn mb-2" id="public-spectator-banner">
            <img src={tournament.bannerUrl} alt="Tournament Banner" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-65" />
          </div>
        )}

        {/* Title and Organizer */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-1">
          <div className="md:col-span-2 flex flex-col md:flex-row gap-4 items-start text-left">
            {tournament.brandingLogoUrl && (
              <img 
                src={tournament.brandingLogoUrl} 
                alt="Organizer Logo" 
                className="w-16 h-16 object-contain rounded-xl border border-slate-800 bg-slate-900/60 p-1.5 shrink-0" 
                id="public-spectator-logo"
              />
            )}
            <div className="space-y-2 flex-1">
              <h2 className="text-2xl font-black text-white tracking-tight leading-none">
                {tournament.name}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-bold text-slate-200">{tournament.game}</span>
                <span>•</span>
                <span>Organized by <strong className="text-slate-300 font-semibold">{tournament.organizerName}</strong></span>
                {tournament.ownerName && tournament.ownerName !== tournament.organizerName && (
                  <>
                    <span>•</span>
                    <span>Owner: <strong className="text-slate-300 font-semibold">{tournament.ownerName}</strong></span>
                  </>
                )}
              </div>
              {tournament.description && (
                <p className="text-xs text-slate-400 font-sans leading-relaxed pt-1.5 max-w-2xl">
                  {tournament.description}
                </p>
              )}
            </div>
          </div>

          {/* Quick Specs right panel */}
          <div className="bg-slate-900/40 border border-slate-850 rounded-xl p-4 flex flex-col justify-center space-y-3 text-xs text-slate-400 font-sans">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Format:</span>
              <span className="text-slate-200 font-semibold">{tournament.format}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Bracket Style:</span>
              <span className="text-slate-200 font-semibold capitalize">{tournament.type} Tournament</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Roster Limit:</span>
              <span className="text-slate-200 font-semibold">{stats.totalParts} / {tournament.maxParticipants} max</span>
            </div>
            {tournament.startDate && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Start Date:</span>
                <span className="text-slate-200 font-semibold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  {new Date(tournament.startDate).toLocaleDateString()}
                </span>
              </div>
            )}
            {/* Unified Tournament Lifecycle Action Buttons */}
            <div className="mt-4 pt-4 border-t border-slate-850/60 space-y-3 text-left w-full">
              {(() => {
                const isOrganizer = hasTournamentOrganizerAccess(currentUser, tournament);

                if (isOrganizer) {
                  return (
                    <button
                      onClick={() => {
                        if (onManageTournament) {
                          onManageTournament();
                        } else {
                          onBack();
                        }
                      }}
                      className="w-full py-2.5 bg-amber-700 hover:bg-amber-800 text-xs font-bold text-white rounded-xl transition cursor-pointer text-center"
                      id="btn-spectator-manage"
                    >
                      Manage Tournament
                    </button>
                  );
                }

                // Completed
                if (tournament.status === TournamentStatus.COMPLETED) {
                  return (
                    <button
                      onClick={() => setActiveTab("standings")}
                      className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700 rounded-xl transition cursor-pointer text-center"
                      id="btn-spectator-results"
                    >
                      View Results
                    </button>
                  );
                }

                // Live
                if (tournament.status === TournamentStatus.LIVE) {
                  return (
                    <button
                      onClick={() => setActiveTab("bracket")}
                      className="w-full py-2.5 bg-rose-700 hover:bg-rose-800 text-xs font-bold text-white rounded-xl transition cursor-pointer text-center"
                      id="btn-spectator-live"
                    >
                      Watch Live
                    </button>
                  );
                }

                // Check registration status
                const isTeamTournament = tournament.tournamentType === "TEAM" || tournament.type === "Team";
                const isRegisteredIndiv = currentUser && tournament.participants?.some((p: any) => p.id === currentUser.id);
                const isRegisteredTeam = currentUser && tournament.participants?.some((p: any) => userCaptainedTeams?.some((team: any) => team.id === p.id));
                const isRegistered = isTeamTournament ? isRegisteredTeam : isRegisteredIndiv;

                if (isRegistered) {
                  return (
                    <div className="space-y-2">
                      <button
                        disabled
                        className="w-full py-2.5 bg-emerald-600/25 text-emerald-400 border border-emerald-500/30 text-xs font-bold rounded-xl text-center flex items-center justify-center gap-1.5 cursor-default"
                        id="btn-spectator-registered"
                      >
                        Registered ✓
                      </button>
                      <button
                        onClick={() => setActiveTab("overview")}
                        className="w-full py-1 text-[11px] font-bold text-blue-400 hover:text-blue-300 text-center transition block"
                        id="btn-spectator-view-details"
                      >
                        View Details
                      </button>
                    </div>
                  );
                }

                // Bracket generated (has rounds or groups)
                const hasBracket = (tournament.rounds && tournament.rounds.length > 0) || (tournament.groups && tournament.groups.length > 0);
                if (hasBracket) {
                  return (
                    <button
                      onClick={() => setActiveTab("bracket")}
                      className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-xl transition cursor-pointer text-center"
                      id="btn-spectator-bracket"
                    >
                      View Bracket
                    </button>
                  );
                }

                // Registration closed or full
                const approvedCount = tournament.participants?.length || 0;
                const isFull = approvedCount >= tournament.maxParticipants;
                if (!tournament.isRegistrationOpen || isFull) {
                  return (
                    <button
                      disabled
                      className="w-full py-2.5 bg-slate-850 text-slate-500 border border-slate-800 text-xs font-bold rounded-xl text-center cursor-not-allowed"
                      id="btn-spectator-waiting"
                    >
                      Waiting for Bracket
                    </button>
                  );
                }

                // Registration Open and No bracket generated: Show Join UI
                if (tournament.status === TournamentStatus.SETUP && tournament.isRegistrationOpen) {
                  return (
                    <div className="space-y-3 w-full">
                      {!currentUser ? (
                        /* Guest view: Prompt login */
                        <button
                          id="btn-guest-join"
                          onClick={() => {
                            alert("Please login or create player account to join.");
                            if (onLoginClick) onLoginClick();
                          }}
                          className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white rounded-xl transition cursor-pointer text-center mt-2"
                        >
                          Join Tournament (Sign In Required)
                        </button>
                      ) : currentUser.role !== "PLAYER" ? (
                        /* Logged-in but not Player (e.g. Organizer) */
                        <div className="p-3 bg-amber-950/20 border border-amber-900/30 rounded-xl text-center">
                          <p className="text-[11px] font-bold text-amber-500">
                            Registration is only open to accounts with the PLAYER role.
                          </p>
                          <p className="text-[10px] text-slate-500 mt-1">
                            Your current role is <span className="font-mono text-amber-500 font-bold">{currentUser.role}</span>.
                          </p>
                        </div>
                      ) : (
                        /* Logged-in PLAYER */
                        <div className="space-y-3 w-full">
                          {isTeamTournament ? (
                            userCaptainedTeams.length > 0 ? (
                              <div className="space-y-3 w-full">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                                    Select Your Team
                                  </label>
                                  <select
                                    value={selectedTeamToRegisterId}
                                    onChange={(e) => setSelectedTeamToRegisterId(e.target.value)}
                                    className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-600"
                                    id="select-team-to-register"
                                  >
                                    {userCaptainedTeams.map((team: any) => (
                                      <option key={team.id} value={team.id}>
                                        {team.teamName}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                
                                {tournament.registrationType === 'private' && (
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                                      Invite Code
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="Enter private invite code"
                                      value={inputInviteCode}
                                      onChange={(e) => setInputInviteCode(e.target.value)}
                                      className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 uppercase font-mono"
                                    />
                                  </div>
                                )}

                                <button
                                  id="btn-team-register"
                                  onClick={() => handleTeamSelfJoin(selectedTeamToRegisterId)}
                                  disabled={!selectedTeamToRegisterId}
                                  className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white transition shadow disabled:opacity-50 cursor-pointer text-center"
                                >
                                  Register Team (Submit Request)
                                </button>
                              </div>
                            ) : (
                              <div className="text-xs text-amber-500 bg-amber-950/20 border border-amber-900/30 p-3 rounded-xl text-left space-y-1">
                                <p className="font-bold">⚠️ You must be a Team Captain to register a team!</p>
                                <p className="text-[10px] text-slate-500 leading-normal">
                                  Create a team and populate your roster on your Teams dashboard before registering.
                                </p>
                              </div>
                            )
                          ) : (
                            /* Individual Tournament */
                            <div className="space-y-3 w-full">
                              {tournament.registrationType === 'private' && (
                                <div className="space-y-1">
                                  <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                                    Invite Code
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="Enter private invite code"
                                    value={inputInviteCode}
                                    onChange={(e) => setInputInviteCode(e.target.value)}
                                    className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 uppercase font-mono"
                                  />
                                </div>
                              )}
                              
                              <button
                                id="btn-self-register"
                                onClick={() => handlePlayerSelfJoin()}
                                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white rounded-xl transition cursor-pointer text-center"
                              >
                                Join Tournament (Submit Request)
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                // Default Fallback
                return (
                  <button
                    onClick={() => setActiveTab("bracket")}
                    className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-xl transition cursor-pointer text-center"
                    id="btn-spectator-bracket-fallback"
                  >
                    View Bracket
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      </div>

      {/* 3. SPECTATOR SECTION TABS */}
      <div className="flex overflow-x-auto border-b border-slate-800 scrollbar-none" id="spectator-tabs-container">
        {[
          { key: "overview", label: "Overview", icon: Info },
          { key: "bracket", label: "Bracket", icon: Trophy },
          { key: "matches", label: "Matches", icon: Activity },
          { key: "standings", label: "Standings", icon: Award },
          { key: "participants", label: "Participants", icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key || (tab.key === "overview" && activeTab === "rules");
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as any)}
              className={`px-4 sm:px-5 py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
                isActive
                  ? "border-blue-600 text-slate-100 font-bold"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
              id={`tab-btn-spectator-${tab.key}`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 4. ACTIVE TAB PANEL RENDERING */}

      {/* TAB 1: OVERVIEW */}
      {(activeTab === "overview" || activeTab === "rules") && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fadeIn" id="spectator-tab-overview">
          {/* Left panel: Description and rules / about */}
          <div className="md:col-span-2 space-y-6">
            <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl space-y-4">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 border-b border-slate-900 pb-3">
                <Info className="w-4 h-4 text-blue-500" />
                About Tournament
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed font-sans whitespace-pre-wrap">
                {tournament.description || "No description provided for this tournament."}
              </p>
            </div>

            {tournament.rules && (
              <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl space-y-4" id="spectator-tab-rules">
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 border-b border-slate-900 pb-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  Official Tournament Rules & Guidelines
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed font-sans whitespace-pre-wrap">
                  {tournament.rules}
                </p>
              </div>
            )}

            {/* Quick stats and progress */}
            <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl space-y-4">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 border-b border-slate-900 pb-3">
                <Activity className="w-4 h-4 text-emerald-500" />
                Active Match Progression
              </h3>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-4 bg-slate-900/40 border border-slate-850 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Completion Rate</span>
                  <span className="text-xl font-extrabold text-blue-400 mt-1 block">{pubAnalytics.completionPercentage}%</span>
                </div>
                <div className="p-4 bg-slate-900/40 border border-slate-850 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Completed Matches</span>
                  <span className="text-xl font-extrabold text-emerald-400 mt-1 block">{pubAnalytics.completedMatches}</span>
                </div>
                <div className="p-4 bg-slate-900/40 border border-slate-850 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Remaining Matches</span>
                  <span className="text-xl font-extrabold text-slate-300 mt-1 block">{pubAnalytics.remainingMatches}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right panel: Metadata grid */}
          <div className="space-y-6">
            <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl space-y-4">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 border-b border-slate-900 pb-3">
                <Calendar className="w-4 h-4 text-blue-500" />
                Tournament Information
              </h3>
              
              <div className="space-y-3 text-xs text-slate-300">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Tournament Name:</span>
                  <span className="font-semibold text-slate-100 max-w-[160px] truncate">{tournament.name}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Game / Sport:</span>
                  <span className="font-semibold text-slate-100">{tournament.game}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Tournament Format:</span>
                  <span className="font-semibold text-slate-100">{tournament.format}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Tournament Type:</span>
                  <span className="font-semibold text-slate-100 capitalize">{tournament.type} Tournament</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Organizer:</span>
                  <span className="font-semibold text-slate-100 max-w-[140px] truncate">{tournament.organizerName}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Status:</span>
                  <span className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase tracking-wide ${
                    tournament.status === TournamentStatus.LIVE 
                      ? "bg-emerald-950/40 text-emerald-400 border border-emerald-900/30" 
                      : tournament.status === TournamentStatus.COMPLETED 
                      ? "bg-indigo-950/40 text-indigo-400 border border-indigo-900/30" 
                      : "bg-amber-950/40 text-amber-300 border border-amber-900/30"
                  }`}>
                    {tournament.status}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Start Date:</span>
                  <span className="font-mono text-slate-100">{tournament.startDate ? new Date(tournament.startDate).toLocaleDateString(undefined, { dateStyle: 'medium' }) : "TBD"}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Registration Status:</span>
                  <span className={`font-bold ${tournament.isRegistrationOpen ? "text-emerald-400" : "text-red-400"}`}>
                    {tournament.isRegistrationOpen ? "Open" : "Closed"}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-900/60">
                  <span className="text-slate-500">Total Participants:</span>
                  <span className="font-semibold text-slate-100">{getTournamentMetrics(tournament).totalRegistrations} / {getTournamentMetrics(tournament).capacity} slots</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BRACKET VIEWER */}
      {activeTab === "bracket" && (
        <div className="space-y-4" id="spectator-tab-bracket">
          <div className="p-3 bg-blue-950/20 border border-blue-900/30 rounded-xl flex items-center gap-2.5 text-xs text-blue-400">
            <Info className="w-4 h-4 shrink-0" />
            <p>
              Click any matchup on the bracket map below to view full round metrics, game rules, and completed scorecards in real-time.
            </p>
          </div>

          <div className="border border-slate-800 bg-slate-950 rounded-2xl p-4 overflow-hidden relative min-h-[500px]">
            <BracketView
              tournament={tournament}
              onMatchClick={(m) => setSelectedMatch(m)}
              isOrganizer={false} // Rigid spectator mode
              onGenerateNextSwiss={() => {}}
              onPropagateGroupPlayoffs={() => {}}
              onViewProfile={onViewProfile}
              currentUser={currentUser}
            />
          </div>
        </div>
      )}

      {/* TAB 3: MATCH CENTER */}
      {activeTab === "matches" && (
        <div className="space-y-4" id="spectator-tab-matches">
          
          {/* Filtering Controls */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-4 bg-slate-950 border border-slate-800 rounded-2xl shadow-lg">
            
            {/* Player Search */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                placeholder="Search competitor..."
                value={matchSearch}
                onChange={(e) => setMatchSearch(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                id="match-center-search"
              />
            </div>

            {/* Status Filter */}
            <select
              value={matchStatusFilter}
              onChange={(e) => setMatchStatusFilter(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
              id="match-center-status-filter"
            >
              <option value="all">All Match Statuses</option>
              <option value={MatchStatus.LIVE}>Live Now</option>
              <option value={MatchStatus.SCHEDULED}>Upcoming / Scheduled</option>
              <option value={MatchStatus.COMPLETED}>Completed</option>
            </select>

            {/* Round Filter */}
            <select
              value={matchRoundFilter}
              onChange={(e) => setMatchRoundFilter(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
              id="match-center-round-filter"
            >
              <option value="all">All Rounds</option>
              {roundNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>

            {/* Match Sort */}
            <select
              value={matchSortOrder}
              onChange={(e) => setMatchSortOrder(e.target.value as any)}
              className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
              id="match-center-sort"
            >
              <option value="round-asc">Sort: Round (Low to High)</option>
              <option value="round-desc">Sort: Round (High to Low)</option>
              <option value="status">Sort: Match Status</option>
            </select>

          </div>

          {/* Match Lists */}
          {filteredMatches.length === 0 ? (
            <div className="text-center py-12 border border-slate-800 rounded-2xl bg-slate-950/25 text-slate-500 text-xs font-sans">
              No matching scheduled or completed matches found in the registry.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="match-center-grid">
              {filteredMatches.map((match) => {
                const isCompleted = match.status === MatchStatus.COMPLETED;
                const isLive = match.status === MatchStatus.LIVE;

                return (
                  <div
                    key={match.id}
                    onClick={() => setSelectedMatch(match)}
                    className="border border-slate-850 hover:border-slate-700 bg-slate-950 hover:bg-slate-900/30 p-4 rounded-xl flex flex-col justify-between transition cursor-pointer group"
                  >
                    <div className="flex items-center justify-between mb-3 border-b border-slate-900 pb-2">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 font-mono">
                        {match.roundName || `Round ${match.roundNumber}`}
                      </span>

                      <span className={`text-[9px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                        isLive 
                          ? "bg-emerald-900/20 text-emerald-400 border border-emerald-800/40" 
                          : isCompleted 
                          ? "bg-slate-900 text-slate-400" 
                          : "bg-blue-950/20 text-blue-400 border border-blue-900/30"
                      }`}>
                        {match.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-7 items-center gap-2 py-2">
                      {/* Player A */}
                      <div className="col-span-3 text-right">
                        {onViewProfile && match.playerAId && match.playerAId !== "TBD" ? (
                          <a
                            href={`/${tournament.type === "Team" ? "teams" : "players"}/${match.playerAId}`}
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                e.preventDefault();
                                e.stopPropagation();
                                const isTeam = tournament.type === "Team";
                                const partA = tournament.participants.find(p => p.id === match.playerAId || p.playerProfileId === match.playerAId || p.userId === match.playerAId);
                                const targetId = isTeam ? match.playerAId! : (partA?.username || partA?.playerProfileId || partA?.userId || match.playerAName || match.playerAId!);
                                onViewProfile(targetId, isTeam ? "team" : "player", match.playerAName || "Player");
                              }
                            }}
                            className={`text-xs font-bold hover:underline hover:text-blue-400 focus:outline-none cursor-pointer ${
                              isCompleted && match.winnerAOrB === 'A' ? 'text-blue-400' : 'text-slate-300'
                            }`}
                          >
                            {match.playerAName || "TBD"}
                          </a>
                        ) : (
                          <span className={`text-xs font-bold block truncate ${
                            isCompleted && match.winnerAOrB === 'A' ? 'text-blue-400' : 'text-slate-300'
                          }`}>
                            {match.playerAName || "TBD"}
                          </span>
                        )}
                        {isCompleted && match.winnerAOrB === 'A' && (
                          <span className="text-[9px] text-blue-400 font-bold block font-sans">Winner</span>
                        )}
                      </div>

                      {/* VS / Score */}
                      <div className="col-span-1 text-center bg-slate-900 py-1 rounded border border-slate-800 flex items-center justify-center font-mono text-xs font-bold">
                        {isCompleted ? (
                          <span className="text-slate-100">
                            {match.scoreA ?? 0} - {match.scoreB ?? 0}
                          </span>
                        ) : (
                          <span className="text-slate-500">VS</span>
                        )}
                      </div>

                      {/* Player B */}
                      <div className="col-span-3 text-left">
                        {onViewProfile && match.playerBId && match.playerBId !== "TBD" ? (
                          <a
                            href={`/${tournament.type === "Team" ? "teams" : "players"}/${match.playerBId}`}
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                e.preventDefault();
                                e.stopPropagation();
                                const isTeam = tournament.type === "Team";
                                const partB = tournament.participants.find(p => p.id === match.playerBId || p.playerProfileId === match.playerBId || p.userId === match.playerBId);
                                const targetId = isTeam ? match.playerBId! : (partB?.username || partB?.playerProfileId || partB?.userId || match.playerBName || match.playerBId!);
                                onViewProfile(targetId, isTeam ? "team" : "player", match.playerBName || "Player");
                              }
                            }}
                            className={`text-xs font-bold hover:underline hover:text-blue-400 focus:outline-none cursor-pointer ${
                              isCompleted && match.winnerAOrB === 'B' ? 'text-blue-400' : 'text-slate-300'
                            }`}
                          >
                            {match.playerBName || "TBD"}
                          </a>
                        ) : (
                          <span className={`text-xs font-bold block truncate ${
                            isCompleted && match.winnerAOrB === 'B' ? 'text-blue-400' : 'text-slate-300'
                          }`}>
                            {match.playerBName || "TBD"}
                          </span>
                        )}
                        {isCompleted && match.winnerAOrB === 'B' && (
                          <span className="text-[9px] text-blue-400 font-bold block font-sans">Winner</span>
                        )}
                      </div>
                    </div>

                    {/* Footer format indicator */}
                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-900 text-[10px] text-slate-500 font-mono">
                      <span>Format: {match.matchFormat || "Single Match"}</span>
                      {match.date && (
                        <span>Scheduled: {new Date(match.date).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STANDINGS & LEADERBOARD */}
      {activeTab === "standings" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn" id="spectator-tab-standings">
          
          {/* Podiums (Left panel) */}
          <div className="lg:col-span-2 space-y-6">
            <TournamentStandingsTab
              tournament={tournament}
              onViewProfile={onViewProfile}
              onMatchClick={(m) => setSelectedMatch(m)}
            />
          </div>

          {/* Active Live Matches Sidebar (Right panel) */}
          <div className="space-y-4">
            <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl space-y-3 shadow-lg">
              <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider font-sans border-b border-slate-900 pb-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                Active Live Games ({activeMatchesCount})
              </h3>

              {allMatches.filter(m => m.status === MatchStatus.LIVE).length === 0 ? (
                <p className="text-xs text-slate-500 italic py-6 text-center font-sans">
                  No matches are currently active right now.
                </p>
              ) : (
                <div className="space-y-3">
                  {allMatches.filter(m => m.status === MatchStatus.LIVE).map(match => (
                    <div
                      key={match.id}
                      onClick={() => setSelectedMatch(match)}
                      className="p-3 bg-slate-900 border border-slate-800 rounded-xl hover:border-slate-700 cursor-pointer transition space-y-1"
                    >
                      <div className="flex justify-between items-center text-[9px] text-emerald-400 font-mono font-bold">
                        <span>LIVE NOW</span>
                        <span>{match.roundName}</span>
                      </div>
                      <div className="text-xs font-bold text-slate-200 flex justify-between">
                        <span className="truncate max-w-[80px]">{match.playerAName || "TBD"}</span>
                        <span className="text-slate-500">VS</span>
                        <span className="truncate max-w-[80px]">{match.playerBName || "TBD"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* TAB 5: PARTICIPANTS */}
      {activeTab === "participants" && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden animate-fadeIn" id="spectator-tab-participants">
          <div className="p-5 border-b border-slate-900 bg-slate-950 flex flex-wrap justify-between items-center gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider font-sans">
                Roster & Competitors ({tournament.participants.length})
              </h3>
              <p className="text-[11px] text-slate-500 font-sans mt-0.5">
                Roster index of all approved and pending competitors.
              </p>
            </div>
          </div>

          {tournament.participants.length === 0 ? (
            <div className="py-16 text-center text-slate-500 space-y-3">
              <Users className="w-12 h-12 text-slate-500 mx-auto" />
              <p className="text-xs font-sans">No participants have registered for this tournament yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-900 bg-slate-900/40 text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                    <th className="p-4 pl-6">Seed</th>
                    <th className="p-4">Name / Team</th>
                    <th className="p-4">Role Type</th>
                    <th className="p-4 text-center">Registration Status</th>
                    <th className="p-4 text-right pr-6">Final Placement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {tournament.participants.map((p) => {
                    const isChamp = tournament.championId === p.id;
                    const isRunner = tournament.runnerUpId === p.id;
                    const isThird = tournament.placements?.third === p.id;
                    const placement = isChamp 
                      ? "🏆 1st (Champion)" 
                      : isRunner 
                      ? "🥈 2nd (Runner-Up)" 
                      : isThird 
                      ? "🥉 3rd Place" 
                      : tournament.participantPlacements?.[p.id] 
                      ? `${tournament.participantPlacements[p.id]}`
                      : "TBD";

                    const status = p.registrationStatus || (p.registrationApproved ? 'Approved' : 'Pending');

                    return (
                      <tr key={p.id} className="hover:bg-slate-900/20 text-xs text-slate-300">
                        <td className="p-4 pl-6 font-mono font-bold text-slate-500">
                          #{p.seed !== undefined && p.seed !== null ? p.seed : "—"}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            {onViewProfile ? (
                              <a
                                href={`/${tournament.type === "Team" ? "teams" : "players"}/${
                                  tournament.type === "Team"
                                    ? p.id
                                    : (p.username || p.playerProfileId || p.userId || p.name)
                                }`}
                                onClick={(e) => {
                                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                    e.preventDefault();
                                    const targetId = tournament.type === "Team"
                                      ? p.id
                                      : (p.username || p.playerProfileId || p.userId || p.name);
                                    onViewProfile(targetId, tournament.type === "Team" ? "team" : "player", p.name);
                                  }
                                }}
                                className="font-bold text-slate-100 hover:underline hover:text-blue-400 focus:outline-none cursor-pointer"
                              >
                                {p.name}
                              </a>
                            ) : (
                              <span className="font-bold text-slate-100">{p.name}</span>
                            )}
                            {p.teamName && (
                              <span className="text-[10px] text-slate-500 font-mono">({p.teamName})</span>
                            )}
                          </div>
                        </td>
                        <td className="p-4 font-medium text-slate-400">
                          {tournament.type}
                        </td>
                        <td className="p-4 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                            status === 'Approved'
                              ? "bg-emerald-950/40 border border-emerald-900/50 text-emerald-400"
                              : status === 'Pending'
                              ? "bg-amber-950/40 border border-amber-900/50 text-amber-400"
                              : "bg-red-950/40 border border-red-900/50 text-red-400"
                          }`}>
                            {status}
                          </span>
                        </td>
                        <td className="p-4 text-right pr-6 font-semibold font-sans">
                          <span className={isChamp ? "text-amber-400" : isRunner ? "text-slate-300" : isThird ? "text-orange-400" : "text-slate-500"}>
                            {placement}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* RENDER MATCH DETAILS MODAL */}
      {selectedMatch && (
        <MatchDetailsModal
          match={selectedMatch}
          tournament={tournament}
          tournamentId={tournament.id}
          game={tournament.game}
          onClose={() => setSelectedMatch(null)}
          onSubmit={async (scoreA, scoreB, notes, winnerAOrB, screenshot, screenshots, structuredResult) => {
            if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
              alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
              return;
            }
            if (!isBackendTournament(tournament, currentUser)) {
              if (onUpdateTournament) {
                const winnerId =
                  winnerAOrB === 'A'
                    ? selectedMatch.playerAId
                    : winnerAOrB === 'B'
                      ? selectedMatch.playerBId
                      : undefined;
                const applyUpdate = (m: Match): Match =>
                  m.id === selectedMatch.id
                    ? {
                        ...m,
                        scoreA,
                        scoreB,
                        notes,
                        winnerAOrB,
                        winnerId,
                        screenshot,
                        screenshots,
                        structuredResult,
                        status: MatchStatus.COMPLETED,
                      }
                    : m;
                const updated: Tournament = {
                  ...tournament,
                  rounds: (tournament.rounds || []).map(r => ({ ...r, matches: r.matches.map(applyUpdate) })),
                  groups: tournament.groups?.map(g => ({
                    ...g,
                    rounds: g.rounds.map(r => ({ ...r, matches: r.matches.map(applyUpdate) })),
                  })),
                  playoffRounds: tournament.playoffRounds?.map(r => ({ ...r, matches: r.matches.map(applyUpdate) })),
                };
                onUpdateTournament(updated);
              }
              setSelectedMatch(null);
              return;
            }
            try {
              await matchService.submitScore({
                matchId: selectedMatch.matchId || selectedMatch.id,
                tournamentId: tournament.id,
                match: selectedMatch,
                scoreA,
                scoreB,
                winnerAOrB,
                notes,
                screenshot,
                screenshots,
                structuredResult,
              });
              const refreshed = await tournamentService.getTournament(tournament.id);
              if (refreshed && onUpdateTournament) {
                onUpdateTournament(refreshed);
              }
              setSelectedMatch(null);
            } catch (err: any) {
              alert(`Failed to save match score: ${err?.message || "Please check backend status and permissions."}`);
            }
          }}
          onReset={() => {}}
          isOrganizer={hasTournamentOrganizerAccess(currentUser, tournament)}
          currentUser={currentUser}
          disputes={tournament.disputes || []}
          participants={tournament.participants || []}
          isTeam={tournament ? (tournament.tournamentType === "TEAM" || tournament.type === "Team") : false}
          onReportDispute={(reason) => {
            if (!currentUser) {
              alert("You must be logged in to file a match dispute.");
              return;
            }
            const userName = currentUser.displayName || currentUser.username || "Anonymous";
            const newDispute = {
              matchId: selectedMatch.id,
              userId: currentUser.id,
              userName,
              reason,
              timestamp: new Date().toISOString()
            };
            if (onSystemLog) {
              onSystemLog(`Competitor "${userName}" filed a match dispute for Match ID ${selectedMatch.id}: ${reason}`);
            }
            if (onUpdateTournament) {
              const updated = {
                ...tournament,
                disputes: [...(tournament.disputes || []), newDispute]
              };
              onUpdateTournament(updated);
            }
          }}
        />
      )}

      {/* HIDDEN POSTER CONTAINER FOR EXQUISITE OFFSCREEN RENDERING */}
      <div 
        id="tournament-public-poster-container" 
        className="fixed top-0 left-[-9999px] w-[600px] bg-slate-950 border border-slate-800 p-8 space-y-6 flex flex-col justify-between"
        style={{ fontFamily: '"Inter", sans-serif' }}
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-slate-900 pb-4">
            <span className="text-xs font-black tracking-widest text-blue-500 uppercase font-mono">BRACTRAC ARENA</span>
            <span className="text-[10px] font-bold text-slate-500 font-mono">LIVE SCORES & STANDINGS</span>
          </div>

          {tournament.bannerUrl && (
            <div className="w-full h-40 overflow-hidden rounded-xl border border-slate-900">
              <img src={tournament.bannerUrl} alt="Banner" className="w-full h-full object-cover" crossOrigin="anonymous" />
            </div>
          )}

          <div className="space-y-2 text-left">
            <h1 className="text-3xl font-black text-slate-100 tracking-tight leading-none">
              {tournament.name}
            </h1>
            <div className="flex gap-2 items-center text-xs text-slate-400 font-sans">
              <span className="px-2 py-0.5 bg-slate-900 rounded-md text-[10px] font-bold text-slate-300">
                {tournament.game}
              </span>
              <span>•</span>
              <span>{tournament.format}</span>
              <span>•</span>
              <span>{tournament.category}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-900">
            <div className="space-y-1">
              <span className="text-[9px] uppercase tracking-wider font-bold text-slate-500 font-mono block">Status</span>
              <span className="text-sm font-extrabold text-blue-400 font-sans block">{tournament.status}</span>
            </div>
            <div className="space-y-1">
              <span className="text-[9px] uppercase tracking-wider font-bold text-slate-500 font-mono block">Competitors Registered</span>
              <span className="text-sm font-extrabold text-slate-200 font-sans block">{tournament.participants.length} Teams</span>
            </div>
            <div className="space-y-1">
              <span className="text-[9px] uppercase tracking-wider font-bold text-slate-500 font-mono block">Start Date</span>
              <span className="text-sm font-extrabold text-slate-200 font-sans block">
                {new Date(tournament.startDate).toLocaleDateString(undefined, { dateStyle: 'long' })}
              </span>
            </div>
            <div className="space-y-1">
              <span className="text-[9px] uppercase tracking-wider font-bold text-slate-500 font-mono block">Organizer</span>
              <span className="text-sm font-extrabold text-slate-200 font-sans block truncate">{tournament.organizerName || "System Agent"}</span>
            </div>
          </div>

          {champion && (
            <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4 flex items-center justify-between mt-4">
              <div className="flex items-center gap-3">
                <Trophy className="w-8 h-8 text-yellow-500" />
                <div className="text-left">
                  <span className="text-[9px] font-bold text-amber-400 uppercase tracking-widest font-mono block">CHAMPION DECLARED</span>
                  <p className="text-lg font-black text-yellow-400 leading-tight">{champion.name}</p>
                </div>
              </div>
              {tournament.brandingLogoUrl && (
                <img src={tournament.brandingLogoUrl} alt="Logo" className="w-12 h-12 object-contain rounded" crossOrigin="anonymous" />
              )}
            </div>
          )}
        </div>

        <div className="border-t border-slate-900 pt-6 flex items-center justify-between gap-6 bg-slate-900/10 p-4 rounded-xl">
          <div className="text-left space-y-1">
            <p className="text-xs font-extrabold text-slate-200 uppercase tracking-wider font-mono">Follow Live Brackets</p>
            <p className="text-[10px] text-slate-400 leading-normal max-w-[320px]">
              Scan the QR Code to follow this tournament, check match scores, brackets, standings, and active spectator feeds in real-time.
            </p>
          </div>
          {qrCodeDataUrl && (
            <div className="bg-white p-2 rounded-xl shrink-0">
              <img src={qrCodeDataUrl} alt="QR" className="w-24 h-24" />
            </div>
          )}
        </div>
      </div>

    </div>
  );
};
