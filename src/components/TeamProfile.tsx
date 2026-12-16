/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { BracketChampState, Team, Tournament, Match, MatchStatus, TournamentStatus } from "../types";
import { getTeamStatistics } from "../utils/statisticsEngine";
import { ProfileHeader } from "./ProfileHeader";
import { TeamStatistics } from "./TeamStatistics";
import { PlayerTournamentHistory } from "./PlayerTournamentHistory";
import { RecentMatches } from "./RecentMatches";
import { GameSpecificTeamStats, ProfileTournamentRecord, ProfileMatchRecord } from "./profileTypes";
import { Gamepad2, Users, Crown, ShieldAlert, Star, Shield, HelpCircle, User, Settings } from "lucide-react";

interface TeamProfileProps {
  teamId: string;
  teamData?: Team | null;
  state: BracketChampState;
  onClose: () => void;
  onViewPlayer?: (playerId: string) => void;
  onMatchClick?: (match: any) => void;
  isCaptain?: boolean;
}

export const TeamProfile: React.FC<TeamProfileProps> = ({
  teamId,
  teamData,
  state,
  onClose,
  onViewPlayer,
  onMatchClick,
  isCaptain
}) => {
  // Find team object (either passed from remote fetch or local state)
  const team = teamData || state.teams.find(t => t.id === teamId);

  // 1. Gather tournaments played by this team to find all games
  const teamTournaments = React.useMemo(() => {
    if (!team) return [];
    return state.tournaments.filter(t => 
      t.participants.some(p => p.id === team.id || p.name.toLowerCase() === team.teamName.toLowerCase())
    );
  }, [state.tournaments, team]);

  const playedGames = React.useMemo(() => {
    const games = new Set<string>();
    teamTournaments.forEach(t => {
      if (t.game) games.add(t.game);
    });
    // Add default fallbacks
    ["Valorant", "BGMI", "Chess", "Football"].forEach(g => games.add(g));
    return Array.from(games);
  }, [teamTournaments]);

  const [selectedGame, setSelectedGame] = React.useState<string>(playedGames[0] || "Valorant");

  // Keep selectedGame in sync if playedGames changes
  React.useEffect(() => {
    if (playedGames.length > 0 && !playedGames.includes(selectedGame)) {
      setSelectedGame(playedGames[0]);
    }
  }, [playedGames, selectedGame]);

  // Compute team statistics
  const teamOverallStats = React.useMemo(() => {
    if (!team) return null;
    return getTeamStatistics(state, team.id);
  }, [state, team]);

  // 2. Compute game-specific team stats
  const gameStats = React.useMemo<GameSpecificTeamStats | null>(() => {
    if (!team || !teamOverallStats) return null;

    // Filter tournaments of selected game
    const gameTourneys = state.tournaments.filter(t => 
      t.game === selectedGame &&
      t.participants.some(p => p.id === team.id || p.name.toLowerCase() === team.teamName.toLowerCase())
    );

    const matchesList: Match[] = [];
    let wins = 0;
    let losses = 0;
    let draws = 0;

    gameTourneys.forEach(t => {
      if (t.rounds) {
        t.rounds.forEach(r => matchesList.push(...(r.matches || [])));
      }
      if (t.groups) {
        t.groups.forEach(g => g.rounds?.forEach(r => matchesList.push(...(r.matches || []))));
      }
      if (t.playoffRounds) {
        t.playoffRounds.forEach(r => matchesList.push(...(r.matches || [])));
      }
    });

    const myMatches = matchesList.filter(m => {
      if (m.status !== MatchStatus.COMPLETED) return false;
      return m.playerAId === team.id || m.playerBId === team.id;
    });

    myMatches.forEach(m => {
      const isPlayerA = m.playerAId === team.id;
      const didIWin = m.winnerId === team.id || 
                       (isPlayerA && m.winnerAOrB === "A") || (!isPlayerA && m.winnerAOrB === "B");
      
      if (m.winnerAOrB === "draw") {
        draws++;
      } else if (didIWin) {
        wins++;
      } else {
        losses++;
      }
    });

    const matchesPlayed = myMatches.length;
    const winRateVal = matchesPlayed > 0 ? ((wins / matchesPlayed) * 100).toFixed(1) : "0.0";

    // Best Finish in selected game
    let bestFinish = "None";
    if (teamOverallStats.timeline) {
      const gameTimeline = teamOverallStats.timeline.filter(record => {
        const t = state.tournaments.find(tourney => tourney.id === record.tournamentId);
        return t?.game === selectedGame;
      });

      if (gameTimeline.length > 0) {
        const order = ["Champion", "Runner-up", "3rd Place", "4th Place", "5th Place", "6th Place", "7th Place", "8th Place"];
        let bestIndex = 999;
        let bestLabel = "Participation";

        gameTimeline.forEach(r => {
          const idx = order.findIndex(o => r.placement.toLowerCase().includes(o.toLowerCase()));
          if (idx !== -1 && idx < bestIndex) {
            bestIndex = idx;
            bestLabel = r.placement;
          } else if (idx === -1 && bestIndex === 999) {
            bestLabel = r.placement;
          }
        });
        bestFinish = bestLabel;
      }
    }

    return {
      game: selectedGame,
      matchesPlayed,
      wins,
      losses,
      draws,
      winRate: `${winRateVal}%`,
      tournamentsParticipated: gameTourneys.length,
      bestFinish
    };
  }, [team, teamOverallStats, selectedGame, state]);

  // 3. Tournament History for Selected Game
  const tournamentHistory = React.useMemo<ProfileTournamentRecord[]>(() => {
    if (!team || !teamOverallStats?.timeline) return [];

    return teamOverallStats.timeline
      .filter(record => {
        const t = state.tournaments.find(tourney => tourney.id === record.tournamentId);
        return t?.game === selectedGame;
      })
      .map(record => {
        const t = state.tournaments.find(tourney => tourney.id === record.tournamentId)!;
        return {
          id: t.id,
          name: t.name,
          game: t.game,
          format: t.format,
          date: t.startDate || new Date().toISOString().split("T")[0],
          placement: record.placement,
          status: t.status
        };
      });
  }, [teamOverallStats, selectedGame, state]);

  // 4. Recent Matches for Selected Game
  const recentMatches = React.useMemo<ProfileMatchRecord[]>(() => {
    if (!team || !teamOverallStats?.matchHistory) return [];

    return teamOverallStats.matchHistory
      .filter(record => {
        const t = state.tournaments.find(tourney => tourney.id === record.tournamentId);
        return t?.game === selectedGame;
      })
      .map(record => {
        const t = state.tournaments.find(tourney => tourney.id === record.tournamentId)!;
        return {
          id: record.id,
          tournamentId: t.id,
          tournamentName: t.name,
          game: t.game,
          opponentId: "",
          opponentName: record.opponentName,
          result: record.result as any,
          score: record.score,
          date: record.date,
          roundName: record.roundName
        };
      });
  }, [teamOverallStats, selectedGame, state]);

  if (!team || !gameStats) {
    return (
      <div className="p-8 text-center" id="team-profile-error">
        <ShieldAlert className="h-10 w-10 text-rose-400 mx-auto mb-4 animate-bounce" />
        <p className="text-white font-extrabold text-lg">Team Profile Offline</p>
        <p className="text-slate-400 text-sm mt-1">We couldn't retrieve profile stats for team ID: {teamId}</p>
      </div>
    );
  }

  // Find captain user
  const captain =
    state.users.find(u => u.id === team.captainId) ||
    (team.players || []).find(p => p.id === team.captainId);
  const captainName = captain ? captain.name : "Team Captain";

  // Roster listing (active players + sub players)
  const rosterMembers = React.useMemo(() => {
    const list: Array<{ id: string; name: string; avatar?: string; role: "Captain" | "Starter" | "Substitute" }> = [];
    
    // Add captain if available
    if (captain) {
      list.push({
        id: captain.id,
        name: captain.name,
        avatar: captain.avatarUrl,
        role: "Captain"
      });
    }

    // Add other players
    (team.players || []).forEach(p => {
      if (p.id === team.captainId) return; // avoid duplicate
      list.push({
        id: p.id,
        name: p.name,
        avatar: p.avatarUrl,
        role: "Starter"
      });
    });

    // Add substitute players
    (team.substitutePlayers || []).forEach(p => {
      list.push({
        id: p.id,
        name: p.name,
        avatar: p.avatarUrl,
        role: "Substitute"
      });
    });

    return list;
  }, [team, captain]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12" id={`team-profile-${team.id}`}>
      
      {/* 1. Header component */}
      <ProfileHeader
        type="team"
        teamData={team}
        captainName={captainName}
        memberCount={rosterMembers.length}
      />

      {/* 2. Main Layout split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Column (Span 4) - Selector and Roster */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Game Selector Box */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-5 space-y-4" id="team-game-selector-box">
            <div className="text-left">
              <h3 className="font-extrabold text-white text-sm flex items-center gap-2">
                <Gamepad2 className="h-4 w-4 text-emerald-400" />
                <span>Team Active Titles</span>
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">Reload stats and match records per game</p>
            </div>

            <div className="flex flex-col gap-1.5">
              {playedGames.map(game => (
                <button
                  key={game}
                  onClick={() => setSelectedGame(game)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-bold transition text-left cursor-pointer ${
                    selectedGame === game
                      ? "bg-emerald-600/10 text-emerald-400 border border-emerald-500/30"
                      : "bg-slate-900/30 text-slate-400 border border-slate-900 hover:border-slate-800 hover:text-slate-200"
                  }`}
                  id={`btn-team-select-game-${game.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  <span>{game}</span>
                  {selectedGame === game && (
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Current Roster */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-5 space-y-4" id="team-roster-box">
            <div className="text-left">
              <h3 className="font-extrabold text-white text-sm flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-400" />
                <span>Roster Lineup</span>
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">Currently active squad members</p>
            </div>

            <div className="space-y-2 text-left">
              {rosterMembers.map(member => {
                const roleBadgeColor = 
                  member.role === "Captain"
                    ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                    : member.role === "Starter"
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      : "bg-blue-500/10 text-blue-400 border-blue-500/20";

                const avatar = member.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(member.name)}`;

                return (
                  <a
                    key={member.id}
                    href={`/players/${member.id}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                        e.preventDefault();
                        onViewPlayer?.(member.id);
                      }
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl bg-slate-900/25 border border-slate-900/40 hover:border-slate-800 transition text-left cursor-pointer group"
                    id={`btn-view-roster-member-${member.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={avatar}
                        alt={member.name}
                        className="h-8 w-8 rounded-xl bg-slate-950 border border-slate-800"
                        referrerPolicy="no-referrer"
                      />
                      <span className="text-xs font-bold text-slate-200 group-hover:text-white transition-colors truncate max-w-[120px] sm:max-w-none">
                        {member.name}
                      </span>
                    </div>

                    <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${roleBadgeColor}`}>
                      {member.role}
                    </span>
                  </a>
                );
              })}
            </div>
          </div>

        </div>

        {/* Right Column (Span 8) - Statistics, Matches, History */}
        {gameStats.tournamentsParticipated === 0 && gameStats.matchesPlayed === 0 ? (
          <div className="lg:col-span-8 bg-slate-950/60 border border-slate-800 rounded-3xl p-12 text-center flex flex-col items-center justify-center space-y-6 min-h-[400px] animate-fadeIn" id="team-premium-empty-state">
            <div className="h-16 w-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center animate-pulse">
              <Gamepad2 className="h-8 w-8 text-emerald-400" />
            </div>
            <div className="space-y-2 max-w-md">
              <h3 className="text-xl font-extrabold text-slate-100 font-sans">No Arena Records Found</h3>
              <p className="text-sm text-slate-400 leading-relaxed font-medium">
                This team has not yet registered or participated in any tournaments for <span className="text-emerald-400 font-bold">{selectedGame}</span>.
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Use the <span className="text-slate-400">Team Active Titles</span> selector on the left to view active records for other game titles.
              </p>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-8 space-y-6">
            
            {/* Team Statistics card */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6" id="team-statistics-container">
              <TeamStatistics stats={gameStats} />
            </div>

            {/* Recent Matches */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6" id="team-recent-matches-container">
              <RecentMatches
                matches={recentMatches}
                onMatchClick={(matchId, tourneyId) => {
                  if (onMatchClick) {
                    const t = state.tournaments.find(tour => tour.id === tourneyId);
                    const matches = t ? t.rounds?.flatMap(r => r.matches || []) || [] : [];
                    const fullMatchObj = matches.find(m => m.id === matchId);
                    if (fullMatchObj) {
                      onMatchClick(fullMatchObj);
                    }
                  }
                }}
              />
            </div>

            {/* Tournament Placement History */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6" id="team-tournament-history-container">
              <PlayerTournamentHistory tournaments={tournamentHistory} />
            </div>

          </div>
        )}

      </div>

    </div>
  );
};
