/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { BracketChampState, UserProfile, Tournament, Match, MatchStatus, TournamentStatus } from "../types";
import { getPlayerStatistics, getUserTeamIds } from "../utils/statisticsEngine";
import { ProfileHeader } from "./ProfileHeader";
import { PlayerStatistics } from "./PlayerStatistics";
import { PlayerTournamentHistory } from "./PlayerTournamentHistory";
import { RecentMatches } from "./RecentMatches";
import { GameSpecificPlayerStats, ProfileTournamentRecord, ProfileMatchRecord, ProfileActivityRecord } from "./profileTypes";
import { Gamepad2, Users, Flame, Calendar, Clock, Compass, ShieldAlert, Zap, Settings } from "lucide-react";

interface PlayerProfileProps {
  userId: string;
  playerData?: UserProfile | null;
  state: BracketChampState;
  onClose: () => void;
  onViewTeam?: (teamId: string) => void;
  onMatchClick?: (match: any) => void;
  isSelf?: boolean;
}

export const PlayerProfile: React.FC<PlayerProfileProps> = ({
  userId,
  playerData,
  state,
  onClose,
  onViewTeam,
  onMatchClick,
  isSelf
}) => {
  // Find player profile
  const player = playerData || state.users.find(u =>
    u.id === userId ||
    (u.username && u.username.toLowerCase() === userId.toLowerCase()) ||
    ((u as any).playerProfileId && (u as any).playerProfileId === userId)
  );
  const myTeamIds = player ? getUserTeamIds({ id: player.id, name: player.name }, state.teams) : [];

  // 1. Gather all tournaments where player/team participated to extract all games played
  const userTournaments = React.useMemo(() => {
    if (!player) return [];
    return state.tournaments.filter(t => 
      t.participants.some(p => p.userId === player.id || p.id === player.id || myTeamIds.includes(p.id))
    );
  }, [state.tournaments, player, myTeamIds]);

  const playedGames = React.useMemo(() => {
    const games = new Set<string>();
    // Add games from tournaments played
    userTournaments.forEach(t => {
      if (t.game) games.add(t.game);
    });
    // Add from favorite games
    if (player?.favoriteGames) {
      player.favoriteGames.forEach(g => games.add(g));
    }
    // Default fallback list to ensure multi-game selection is always present
    ["Valorant", "BGMI", "Chess", "Football"].forEach(g => games.add(g));
    return Array.from(games);
  }, [userTournaments, player]);

  // Selected game state
  const [selectedGame, setSelectedGame] = React.useState<string>(playedGames[0] || "Valorant");

  // Keep selectedGame in sync if games change
  React.useEffect(() => {
    if (playedGames.length > 0 && !playedGames.includes(selectedGame)) {
      setSelectedGame(playedGames[0]);
    }
  }, [playedGames, selectedGame]);

  // Retrieve player overall statistics
  const playerOverallStats = React.useMemo(() => {
    if (!player) return null;
    return getPlayerStatistics(state, player.id, player.name, player.email);
  }, [state, player]);

  // 2. Compute game-specific stats by filtering tournaments of selectedGame
  const gameStats = React.useMemo<GameSpecificPlayerStats | null>(() => {
    if (!player || !playerOverallStats) return null;

    // Filter tournaments of selected game
    const gameTourneys = state.tournaments.filter(t => 
      t.game === selectedGame &&
      t.participants.some(p => p.userId === player.id || p.id === player.id || myTeamIds.includes(p.id))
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

    // Filter completed matches involving user or user's team
    const myMatches = matchesList.filter(m => {
      if (m.status !== MatchStatus.COMPLETED) return false;
      const isPlayerA = m.playerAId === player.id || m.playerAName?.toLowerCase() === player.name.toLowerCase() || myTeamIds.includes(m.playerAId || "");
      const isPlayerB = m.playerBId === player.id || m.playerBName?.toLowerCase() === player.name.toLowerCase() || myTeamIds.includes(m.playerBId || "");
      return isPlayerA || isPlayerB;
    });

    myMatches.forEach(m => {
      const isPlayerA = m.playerAId === player.id || m.playerAName?.toLowerCase() === player.name.toLowerCase() || myTeamIds.includes(m.playerAId || "");
      const didIWin = m.winnerId === player.id || myTeamIds.includes(m.winnerId || "") || 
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
    if (playerOverallStats.timeline) {
      const gameTimeline = playerOverallStats.timeline.filter(record => {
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

    // Resolve current team for this selected game
    // Find a team of the player that participates in a tournament of this game
    let currentTeamObj: { id: string; name: string; logo?: string } | null = null;
    const playerTeams = state.teams.filter(t => myTeamIds.includes(t.id));
    
    // Find team registered in a tournament of selectedGame
    const activeTeamForGame = playerTeams.find(team => 
      state.tournaments.some(t => 
        t.game === selectedGame && t.participants.some(p => p.id === team.id)
      )
    );

    const mainTeam = activeTeamForGame || playerTeams[0];
    if (mainTeam) {
      currentTeamObj = {
        id: mainTeam.id,
        name: mainTeam.teamName,
        logo: mainTeam.logo
      };
    }

    return {
      game: selectedGame,
      matchesPlayed,
      wins,
      losses,
      draws,
      winRate: `${winRateVal}%`,
      tournamentsParticipated: gameTourneys.length,
      bestFinish,
      currentTeam: currentTeamObj
    };
  }, [player, playerOverallStats, selectedGame, state, myTeamIds]);

  // 3. Tournament History for Selected Game
  const tournamentHistory = React.useMemo<ProfileTournamentRecord[]>(() => {
    if (!player || !playerOverallStats?.timeline) return [];

    return playerOverallStats.timeline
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
  }, [playerOverallStats, selectedGame, state]);

  // 4. Recent Matches for Selected Game
  const recentMatches = React.useMemo<ProfileMatchRecord[]>(() => {
    if (!player || !playerOverallStats?.matchHistory) return [];

    return playerOverallStats.matchHistory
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
  }, [playerOverallStats, selectedGame, state]);

  // 5. Teams (Current team vs Previous Teams)
  const teamsData = React.useMemo(() => {
    const playerTeams = state.teams.filter(t => myTeamIds.includes(t.id));
    const currentTeam = gameStats?.currentTeam;
    const previousTeams = playerTeams.filter(t => !currentTeam || t.id !== currentTeam.id);

    return {
      currentTeam,
      previousTeams
    };
  }, [state, myTeamIds, gameStats]);

  // 6. Activity Logs
  const activityRecords = React.useMemo<ProfileActivityRecord[]>(() => {
    if (!player) return [];
    const activities: ProfileActivityRecord[] = [];

    // Upcomimg Match Lookup
    let upcomingMatch: Match | null = null;
    let upcomingTourney: Tournament | null = null;

    for (const t of state.tournaments) {
      if (t.game !== selectedGame) continue;
      const tMatches = t.rounds ? t.rounds.flatMap(r => r.matches || []) : [];
      
      const foundMatch = tMatches.find(m => {
        if (m.status === MatchStatus.COMPLETED || m.status === MatchStatus.LOCKED) return false;
        const isPlayerA = m.playerAId === player.id || m.playerAName?.toLowerCase() === player.name.toLowerCase() || myTeamIds.includes(m.playerAId || "");
        const isPlayerB = m.playerBId === player.id || m.playerBName?.toLowerCase() === player.name.toLowerCase() || myTeamIds.includes(m.playerBId || "");
        return isPlayerA || isPlayerB;
      });

      if (foundMatch) {
        upcomingMatch = foundMatch;
        upcomingTourney = t;
        break;
      }
    }

    if (upcomingMatch && upcomingTourney) {
      const oppName = upcomingMatch.playerAId === player.id || myTeamIds.includes(upcomingMatch.playerAId || "")
        ? (upcomingMatch.playerBName || "TBD")
        : (upcomingMatch.playerAName || "TBD");

      activities.push({
        id: `act-upcoming-${upcomingMatch.id}`,
        type: "match_upcoming",
        title: "Upcoming Match Scheduled",
        description: `Facing ${oppName} in ${upcomingMatch.roundName} of ${upcomingTourney.name}`,
        date: upcomingMatch.date || upcomingTourney.startDate || "Upcoming",
        game: selectedGame,
        linkId: upcomingMatch.id
      });
    }

    // Recent Match Completed Lookup
    const lastMatch = recentMatches[0];
    if (lastMatch) {
      activities.push({
        id: `act-completed-${lastMatch.id}`,
        type: "match_completed",
        title: `Match Series Completed (${lastMatch.result})`,
        description: `Scored ${lastMatch.score} vs ${lastMatch.opponentName} in ${lastMatch.tournamentName}`,
        date: lastMatch.date,
        game: selectedGame,
        linkId: lastMatch.id
      });
    }

    // Registered Tournament Lookup (In Setup Status)
    const registeredTourneysInSetup = userTournaments.filter(t => t.status === TournamentStatus.SETUP && t.game === selectedGame);
    registeredTourneysInSetup.forEach(t => {
      activities.push({
        id: `act-reg-${t.id}`,
        type: "registration",
        title: "Registered for Tournament",
        description: `Successfully locked spot for ${t.name} (${t.format})`,
        date: t.startDate || "Setup Mode",
        game: selectedGame,
        linkId: t.id
      });
    });

    // Default Activity if none
    if (activities.length === 0) {
      activities.push({
        id: "act-joined",
        type: "active",
        title: "Profile Created & Active",
        description: `Competitor profile established on BracTrac ecosystem.`,
        date: player.joinedDate?.split("T")[0] || "January 2026"
      });
    }

    return activities;
  }, [player, selectedGame, state, myTeamIds, recentMatches, userTournaments]);

  if (!player || !gameStats) {
    return (
      <div className="p-8 text-center" id="player-profile-error">
        <ShieldAlert className="h-10 w-10 text-rose-400 mx-auto mb-4 animate-bounce" />
        <p className="text-white font-extrabold text-lg">Competitor Profile Offline</p>
        <p className="text-slate-400 text-sm mt-1">We couldn't retrieve profile stats for player ID: {userId}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12" id={`player-profile-${player.id}`}>
      
      {/* 1. Header component */}
      <ProfileHeader type="player" playerData={player} />

      {/* 2. Game selector and Main Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Column (Span 4) - Navigation, Selector, Teams, Activity */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Game Selector Box */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-5 space-y-4" id="player-game-selector-box">
            <div className="text-left">
              <h3 className="font-extrabold text-white text-sm flex items-center gap-2">
                <Gamepad2 className="h-4 w-4 text-blue-400" />
                <span>Competitor Titles</span>
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">Select a game to reload all profile telemetry</p>
            </div>

            <div className="flex flex-col gap-1.5">
              {playedGames.map(game => (
                <button
                  key={game}
                  onClick={() => setSelectedGame(game)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-bold transition text-left cursor-pointer ${
                    selectedGame === game
                      ? "bg-blue-600/10 text-blue-400 border border-blue-500/30"
                      : "bg-slate-900/30 text-slate-400 border border-slate-900 hover:border-slate-800 hover:text-slate-200"
                  }`}
                  id={`btn-select-game-${game.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  <span>{game}</span>
                  {selectedGame === game && (
                    <span className="h-2 w-2 rounded-full bg-blue-400 animate-pulse"></span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Teams list */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-5 space-y-4" id="player-teams-box">
            <div className="text-left">
              <h3 className="font-extrabold text-white text-sm flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-400" />
                <span>Teams</span>
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">Current roster allocations for {selectedGame}</p>
            </div>

            <div className="space-y-3.5 text-left">
              {teamsData.currentTeam ? (
                <div className="p-3 bg-slate-900/40 border border-emerald-500/20 rounded-2xl flex items-center gap-3">
                  <img
                    src={teamsData.currentTeam.logo || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(teamsData.currentTeam.name)}`}
                    alt={teamsData.currentTeam.name}
                    className="h-8 w-8 rounded-lg bg-slate-900 border border-slate-800 p-1 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <span className="text-[9px] uppercase font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono">Current</span>
                    <a
                      href={`/teams/${teamsData.currentTeam.id}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                          e.preventDefault();
                          onViewTeam?.(teamsData.currentTeam!.id);
                        }
                      }}
                      className="block text-xs font-bold text-slate-200 hover:text-emerald-400 transition hover:underline mt-1 cursor-pointer"
                    >
                      {teamsData.currentTeam.name}
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-900/20 border border-slate-800/80 rounded-2xl text-center">
                  <p className="text-xs font-bold text-slate-400 font-sans">Independent Competitor</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Not signed to any team rosters</p>
                </div>
              )}

              {teamsData.previousTeams.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-slate-900">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Other Affiliations</p>
                  <div className="grid grid-cols-1 gap-2">
                    {teamsData.previousTeams.map(prevTeam => (
                      <a
                        key={prevTeam.id}
                        href={`/teams/${prevTeam.id}`}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                            e.preventDefault();
                            onViewTeam?.(prevTeam.id);
                          }
                        }}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-900/25 border border-slate-900 hover:border-slate-800 transition text-left cursor-pointer w-full text-xs font-bold text-slate-300 hover:text-white"
                      >
                        <img
                          src={prevTeam.logo || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(prevTeam.teamName)}`}
                          alt={prevTeam.teamName}
                          className="h-6 w-6 rounded bg-slate-900 border border-slate-800 p-0.5 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <span className="truncate">{prevTeam.teamName}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Activity Section */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-5 space-y-4" id="player-activity-box">
            <div className="text-left">
              <h3 className="font-extrabold text-white text-sm flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400 animate-pulse" />
                <span>Ecosystem Activity</span>
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">Recent platform checkpoints</p>
            </div>

            <div className="space-y-3.5 text-left font-sans">
              {activityRecords.map((activity) => {
                const isUpcoming = activity.type === "match_upcoming";
                const isReg = activity.type === "registration";

                const dotColor = isUpcoming
                  ? "bg-amber-400 border-amber-400/20"
                  : isReg
                    ? "bg-blue-400 border-blue-400/20"
                    : "bg-emerald-400 border-emerald-400/20";

                return (
                  <div key={activity.id} className="flex gap-3 relative group">
                    <div className="flex flex-col items-center shrink-0 mt-1">
                      <span className={`h-2.5 w-2.5 rounded-full border-4 ${dotColor}`}></span>
                      <span className="w-[1px] bg-slate-800 grow mt-1 group-last:hidden"></span>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[11px] font-black text-slate-100 leading-none">{activity.title}</p>
                      <p className="text-xs text-slate-400 font-medium leading-normal">{activity.description}</p>
                      <p className="text-[10px] text-slate-500 font-semibold font-mono">{activity.date}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* Right Column (Span 8) - Statistics, Recent Matches, Tournament History */}
        {gameStats.tournamentsParticipated === 0 && gameStats.matchesPlayed === 0 ? (
          <div className="lg:col-span-8 bg-slate-950/60 border border-slate-800 rounded-3xl p-12 text-center flex flex-col items-center justify-center space-y-6 min-h-[400px] animate-fadeIn" id="player-premium-empty-state">
            <div className="h-16 w-16 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center animate-pulse">
              <Gamepad2 className="h-8 w-8 text-blue-400" />
            </div>
            <div className="space-y-2 max-w-md">
              <h3 className="text-xl font-extrabold text-slate-100 font-sans">No Arena Records Found</h3>
              <p className="text-sm text-slate-400 leading-relaxed font-medium">
                This competitor has not yet registered or participated in any tournaments for <span className="text-blue-400 font-bold">{selectedGame}</span>.
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Use the <span className="text-slate-400">Competitor Titles</span> selector on the left to view active records for other game titles.
              </p>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-8 space-y-6">
            
            {/* Statistics Block */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6" id="player-statistics-container">
              <PlayerStatistics stats={gameStats} onViewTeam={onViewTeam} />
            </div>

            {/* Recent Matches */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6" id="player-recent-matches-container">
              <RecentMatches
                matches={recentMatches}
                onMatchClick={(matchId, tourneyId) => {
                  if (onMatchClick) {
                    // Find complete match object to dispatch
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
            <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6" id="player-tournament-history-container">
              <PlayerTournamentHistory tournaments={tournamentHistory} />
            </div>

          </div>
        )}

      </div>

    </div>
  );
};
