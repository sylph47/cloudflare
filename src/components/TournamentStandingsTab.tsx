import React from "react";
import { Tournament, TournamentFormat, TournamentStatus, Match, Group, MatchStatus, Round } from "../types";
import { getFinalPlacements } from "../utils/tournamentEngine";
import { Trophy, Award, Medal, Sparkles, AlertCircle, Calendar, Grid, List, Table, Clock, Lock, Layers } from "lucide-react";
import { getGroupStandings } from "../utils/bracketGenerator";
import { RoundRobinMatrix } from "./RoundRobinMatrix";
import { isOnlineOrEsportsTournament } from "../utils/tournamentResourceRules";

export const formatPlacementLabel = (st: any, standings: any[]): string => {
  if (st.rank === undefined) {
    return st.placementLabel || "TBD";
  }
  const sharedCount = standings.filter(item => item.rank === st.rank).length;
  if (sharedCount > 1) {
    const endRank = st.rank + sharedCount - 1;
    return `${st.rank}-${endRank}`;
  }
  return String(st.rank);
};

interface TournamentStandingsTabProps {
  tournament: Tournament;
  onViewProfile?: (id: string, type: "player" | "team", nameFallback?: string) => void;
  onMatchClick?: (match: Match) => void;
}

export const TournamentStandingsTab: React.FC<TournamentStandingsTabProps> = ({
  tournament,
  onViewProfile,
  onMatchClick
}) => {
  const isOnline = isOnlineOrEsportsTournament(tournament);
  const isRoundRobinOrGroup = React.useMemo(() => {
    return tournament.format === TournamentFormat.ROUND_ROBIN ||
      tournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
      tournament.format === TournamentFormat.MULTI_STAGE ||
      !!tournament.groups;
  }, [tournament]);

  const [activeSubTab, setActiveSubTab] = React.useState<'fixtures' | 'standings' | 'matrix'>(
    isRoundRobinOrGroup ? 'matrix' : 'standings'
  );

  React.useEffect(() => {
    if (isRoundRobinOrGroup) {
      setActiveSubTab('matrix');
    } else {
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      setActiveSubTab(isMobile ? 'fixtures' : 'standings');
    }
  }, [isRoundRobinOrGroup]);

  const [selectedGroupId, setSelectedGroupId] = React.useState<string>('all');
  const [density, setDensity] = React.useState<'comfortable' | 'compact'>('comfortable');

  // Overall Standings
  const overallStandings = React.useMemo(() => {
    return getFinalPlacements(tournament) || [];
  }, [tournament]);

  // Find champion and runner up objects/names
  const champion = React.useMemo(() => {
    const id = tournament.format === TournamentFormat.SWISS
      ? overallStandings?.[0]?.participantId
      : (tournament?.championId || overallStandings?.[0]?.participantId);
    return id ? tournament?.participants?.find(p => p.id === id) : undefined;
  }, [tournament, overallStandings]);

  const runnerUp = React.useMemo(() => {
    const id = tournament.format === TournamentFormat.SWISS
      ? overallStandings?.[1]?.participantId
      : (tournament?.runnerUpId || overallStandings?.[1]?.participantId);
    return id ? tournament?.participants?.find(p => p.id === id) : undefined;
  }, [tournament, overallStandings]);

  const thirdPlace = React.useMemo(() => {
    const id = tournament.format === TournamentFormat.SWISS
      ? overallStandings?.[2]?.participantId
      : (tournament?.placements?.third || overallStandings?.[2]?.participantId);
    return id ? tournament?.participants?.find(p => p.id === id) : undefined;
  }, [tournament, overallStandings]);

  if (tournament.status === TournamentStatus.SETUP) {
    return (
      <div className="p-8 border border-dashed border-slate-800 rounded-2xl text-center text-slate-500 text-xs flex flex-col items-center gap-2">
        <AlertCircle className="w-8 h-8 text-slate-500" />
        <div>
          Standings are only calculated once brackets are generated and matches begin.
        </div>
      </div>
    );
  }

  // Calculate Group specific standings if any
  const groupsToRender = React.useMemo(() => {
    if (!tournament.groups) return [];
    if (selectedGroupId === 'all') return tournament.groups;
    return tournament.groups.filter(g => g.id === selectedGroupId);
  }, [tournament.groups, selectedGroupId]);

  const groupStandingsMap = React.useMemo(() => {
    const map: Record<string, any[]> = {};
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        map[g.id] = getGroupStandings(g, tournament.participants, tournament);
      });
    }
    return map;
  }, [tournament]);

  // Group matches hierarchically by Stage, Group, and Round for Fixtures Tab
  const stagesData = React.useMemo(() => {
    const list: {
      stageName: string;
      groups: {
        groupName: string;
        rounds: {
          roundName: string;
          matches: Match[];
        }[];
      }[];
    }[] = [];

    const addGroupToStage = (groupsList: any[], name: string, rounds: Round[]) => {
      const roundsList: any[] = [];
      rounds.forEach(r => {
        if (r.matches && r.matches.length > 0) {
          roundsList.push({
            roundName: r.name || `Round ${r.roundNumber}`,
            matches: r.matches
          });
        }
      });
      if (roundsList.length > 0) {
        groupsList.push({
          groupName: name,
          rounds: roundsList
        });
      }
    };

    // If multi-stage
    if (tournament.stages && tournament.stages.length > 0) {
      tournament.stages.forEach(s => {
        const stageGroups: any[] = [];
        if (s.groups && s.groups.length > 0) {
          const filtered = selectedGroupId === 'all'
            ? s.groups
            : s.groups.filter(g => g.id === selectedGroupId);
          filtered.forEach(g => {
            addGroupToStage(stageGroups, g.name, g.rounds || []);
          });
        }
        if (selectedGroupId === 'all' && s.rounds && s.rounds.length > 0) {
          addGroupToStage(stageGroups, "Main Stage", s.rounds);
        }
        if (selectedGroupId === 'all' && s.playoffRounds && s.playoffRounds.length > 0) {
          addGroupToStage(stageGroups, "Playoffs", s.playoffRounds);
        }

        if (stageGroups.length > 0) {
          list.push({
            stageName: s.name,
            groups: stageGroups
          });
        }
      });
    } else {
      // Single Stage
      let stageName = "Group Stage";
      if (tournament.format === TournamentFormat.ROUND_ROBIN) {
        stageName = "Round Robin Stage";
      } else if (tournament.format === TournamentFormat.SWISS) {
        stageName = "Swiss Stage";
      } else if (tournament.format === TournamentFormat.SINGLE_ELIMINATION) {
        stageName = "Single Elimination Bracket";
      } else if (tournament.format === TournamentFormat.DOUBLE_ELIMINATION) {
        stageName = "Double Elimination Bracket";
      } else if (tournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        stageName = "Group Stage & Playoffs";
      }

      const stageGroups: any[] = [];
      if (tournament.groups && tournament.groups.length > 0) {
        const filtered = selectedGroupId === 'all'
          ? tournament.groups
          : tournament.groups.filter(g => g.id === selectedGroupId);
        filtered.forEach(g => {
          addGroupToStage(stageGroups, g.name, g.rounds || []);
        });
      }
      
      if (selectedGroupId === 'all' && tournament.rounds && tournament.rounds.length > 0) {
        addGroupToStage(stageGroups, "Main Stage", tournament.rounds);
      }

      if (selectedGroupId === 'all' && tournament.playoffRounds && tournament.playoffRounds.length > 0) {
        addGroupToStage(stageGroups, "Playoffs", tournament.playoffRounds);
      }

      if (stageGroups.length > 0) {
        list.push({
          stageName,
          groups: stageGroups
        });
      }
    }

    return list;
  }, [tournament, selectedGroupId]);

  return (
    <div className="space-y-6" id="tournament-standings-tab-container">
      {/* LOCAL NAV FOR STANDINGS & FIXTURES */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-950 p-4 rounded-2xl border border-slate-850">
        <div className="flex items-center gap-1.5 bg-slate-900/60 p-1 rounded-xl border border-slate-800/80">
          {isRoundRobinOrGroup ? (
            <>
              <button
                onClick={() => setActiveSubTab('matrix')}
                className={`px-4 py-2 rounded-lg text-xs font-bold font-sans transition flex items-center gap-1.5 cursor-pointer ${
                  activeSubTab === 'matrix'
                    ? 'bg-blue-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                id="subtab-match-matrix"
              >
                <Table className="w-3.5 h-3.5" /> Overview Grid
              </button>
              <button
                onClick={() => setActiveSubTab('standings')}
                className={`px-4 py-2 rounded-lg text-xs font-bold font-sans transition flex items-center gap-1.5 cursor-pointer ${
                  activeSubTab === 'standings'
                    ? 'bg-blue-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                id="subtab-standings"
              >
                <Trophy className="w-3.5 h-3.5" /> Standings
              </button>
              <button
                onClick={() => setActiveSubTab('fixtures')}
                className={`px-4 py-2 rounded-lg text-xs font-bold font-sans transition flex items-center gap-1.5 cursor-pointer ${
                  activeSubTab === 'fixtures'
                    ? 'bg-blue-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                id="subtab-fixtures"
              >
                <Calendar className="w-3.5 h-3.5" /> Fixtures
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setActiveSubTab('standings')}
                className={`px-4 py-2 rounded-lg text-xs font-bold font-sans transition flex items-center gap-1.5 cursor-pointer ${
                  activeSubTab === 'standings'
                    ? 'bg-blue-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                id="subtab-standings"
              >
                <Trophy className="w-3.5 h-3.5" /> Standings
              </button>
              <button
                onClick={() => setActiveSubTab('fixtures')}
                className={`px-4 py-2 rounded-lg text-xs font-bold font-sans transition flex items-center gap-1.5 cursor-pointer ${
                  activeSubTab === 'fixtures'
                    ? 'bg-blue-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                id="subtab-fixtures"
              >
                <Calendar className="w-3.5 h-3.5" /> Fixtures
              </button>
            </>
          )}
        </div>

        {/* Group Filter & Density Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {isRoundRobinOrGroup && tournament.groups && tournament.groups.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold">Filter Group:</span>
              <select
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
              >
                <option value="all">All Groups</option>
                {tournament.groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
          )}

          {(activeSubTab === 'fixtures' || activeSubTab === 'matrix') && (
            <div className="flex items-center gap-1 bg-slate-900/60 p-1 rounded-xl border border-slate-800/80">
              <button
                onClick={() => setDensity('comfortable')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold font-sans transition cursor-pointer ${
                  density === 'comfortable'
                    ? 'bg-blue-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                id="density-comfortable"
              >
                Comfortable
              </button>
              <button
                onClick={() => setDensity('compact')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold font-sans transition cursor-pointer ${
                  density === 'compact'
                    ? 'bg-blue-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                id="density-compact"
              >
                Compact
              </button>
            </div>
          )}
        </div>
      </div>

      {/* RENDER ACTIVE SUBTAB */}
      {activeSubTab === 'standings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn" id="admin-tab-standings">
          {/* Podiums (Left panel) */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Visual Podiums (Only show if we are completed or not filtered by group) */}
            {selectedGroupId === 'all' && (
              <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl space-y-4">
                <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider font-sans border-b border-slate-900 pb-3">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  Podium Placements
                </h3>

                <div className="grid grid-cols-3 gap-4 pt-4 items-end text-center">
                  {/* 2nd Place */}
                  <div className="bg-slate-900/40 border border-slate-850 p-5 rounded-2xl space-y-2 flex flex-col justify-end min-h-[160px] hover:border-slate-800 transition">
                    <div className="mx-auto w-10 h-10 rounded-full bg-slate-800/80 flex items-center justify-center font-black text-slate-300 border border-slate-700 font-mono text-sm shadow-md">2</div>
                    <h4 className="text-xs font-extrabold text-slate-200 truncate mt-2">
                      {runnerUp ? runnerUp.name : "TBD"}
                    </h4>
                    <span className="text-[9px] text-slate-500 uppercase tracking-wider font-black">Runner-Up</span>
                  </div>

                  {/* 1st Place (Champion) */}
                  <div className="bg-blue-950/20 border-2 border-amber-500/50 p-6 rounded-2xl space-y-2 flex flex-col justify-end min-h-[190px] shadow-xl shadow-amber-950/10 hover:border-amber-500/80 transition relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-amber-500 text-slate-950 text-[8px] font-black uppercase px-2 py-0.5 tracking-wider rounded-bl-lg font-mono flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" /> Champ
                    </div>
                    <Trophy className="w-12 h-12 text-amber-400 mx-auto animate-bounce mb-1" />
                    <h4 className="text-sm font-black text-slate-100 truncate">
                      {champion ? champion.name : "TBD"}
                    </h4>
                    <span className="text-[9px] text-amber-400 uppercase tracking-wider font-black">Champion</span>
                  </div>

                  {/* 3rd Place */}
                  <div className="bg-slate-900/40 border border-slate-850 p-5 rounded-2xl space-y-2 flex flex-col justify-end min-h-[140px] hover:border-slate-800 transition">
                    <div className="mx-auto w-10 h-10 rounded-full bg-slate-800/80 flex items-center justify-center font-black text-amber-400 border border-slate-750 font-mono text-sm shadow-md">3</div>
                    <h4 className="text-xs font-bold text-slate-200 truncate mt-2">
                      {thirdPlace ? thirdPlace.name : "TBD"}
                    </h4>
                    <span className="text-[9px] text-slate-500 uppercase tracking-wider font-black">Third Place</span>
                  </div>
                </div>
              </div>
            )}

            {/* Render Group-by-Group Standings or Overall Standings */}
            {tournament.groups && tournament.groups.length > 0 ? (
              groupsToRender.map(g => {
                const groupStandings = groupStandingsMap[g.id] || [];
                // Calculate qualification count from options or default to 2
                const qualificationCount = tournament.scoringSystem?.useSeries ? 2 : (tournament.stages?.[0]?.options?.qualificationCount || tournament.stages?.[0]?.options?.groupCount ? (tournament.stages?.[0]?.options?.qualificationCount || 2) : 2);
                
                return (
                  <div key={g.id} className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-lg mb-6" id={`group-standings-card-${g.id}`}>
                    <div className="p-4 border-b border-slate-900 bg-slate-900/20 flex justify-between items-center">
                      <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-sans flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-blue-500"></span>
                        {g.name} Standings
                      </h3>
                      <span className="text-[10px] text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 font-mono">
                        Top {qualificationCount} Advance
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-900 bg-slate-900/40 text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                            <th className="p-3 pl-4">Rank</th>
                            <th className="p-3">Competitor Name</th>
                            <th className="p-3 text-center">Played</th>
                            <th className="p-3 text-center">Wins</th>
                            <th className="p-3 text-center">Draws</th>
                            <th className="p-3 text-center">Losses</th>
                            <th className="p-3 text-center">Points</th>
                            <th className="p-3 text-center">Score Diff</th>
                            <th className="p-3 text-right pr-4">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900">
                          {groupStandings.map((st, idx) => {
                            const rank = idx + 1;
                            const isQualified = rank <= qualificationCount;
                            const allGroupMatchesCompleted = g.rounds.every(r => r.matches.every(m => m.status === MatchStatus.COMPLETED));
                            const isEliminated = allGroupMatchesCompleted && !isQualified;

                            const p = tournament.participants.find(part => part.id === st.id);
                            return (
                              <tr key={st.id} className={`hover:bg-slate-900/20 text-xs text-slate-300 ${isQualified ? 'bg-emerald-950/5' : ''}`}>
                                <td className="p-3 pl-4 font-mono font-bold text-slate-400">
                                  {rank}
                                </td>
                                <td className="p-3 font-semibold text-slate-100 flex items-center gap-1.5">
                                  {rank === 1 && <Award className="w-4 h-4 text-amber-400 shrink-0" />}
                                  {onViewProfile && p ? (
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
                                      className="hover:underline hover:text-blue-400 font-bold text-slate-100 text-left focus:outline-none cursor-pointer"
                                    >
                                      {st.name}
                                    </a>
                                  ) : (
                                    <span>{st.name}</span>
                                  )}
                                  {st.tiebreakReason && (
                                    <span className="text-[9px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded px-1.5 py-0.5 ml-1" title={`Advanced by ${st.tiebreakReason}`}>
                                      {st.tiebreakReason}
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-center font-mono text-slate-400">{st.played}</td>
                                <td className="p-3 text-center font-mono text-emerald-400 font-bold">{st.wins}</td>
                                <td className="p-3 text-center font-mono text-slate-400">{st.draws}</td>
                                <td className="p-3 text-center font-mono text-rose-400">{st.losses}</td>
                                <td className="p-3 text-center font-mono text-blue-400 font-extrabold">{st.points}</td>
                                <td className="p-3 text-center font-mono font-medium text-slate-300">{st.scoreDiff > 0 ? `+${st.scoreDiff}` : st.scoreDiff}</td>
                                <td className="p-3 text-right pr-4 font-sans text-[10px]">
                                  {isQualified ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold font-mono">
                                      🟢 Qualified
                                    </span>
                                  ) : isEliminated ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 font-semibold font-mono">
                                      🔴 Eliminated
                                    </span>
                                  ) : (
                                    <span className="text-slate-500 font-mono">Active</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            ) : (
              /* Regular Standings List Table */
              <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
                <div className="p-4 border-b border-slate-900 bg-slate-950 flex justify-between items-center">
                  <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-sans">
                    Tournament Standings & Performance
                  </h3>
                  <span className="text-[10px] bg-slate-900 text-slate-400 px-2.5 py-1 rounded-lg border border-slate-800 font-mono">
                    {tournament.format} Format
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-900 bg-slate-900/40 text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                        <th className="p-3 pl-4">Rank</th>
                        <th className="p-3">Competitor Name</th>
                        <th className="p-3 text-center">Played</th>
                        <th className="p-3 text-center">Wins</th>
                        <th className="p-3 text-center">Losses</th>
                        {tournament.format === TournamentFormat.SWISS && (
                          <>
                            <th className="p-3 text-center">Points</th>
                            <th className="p-3 text-center font-mono">Buchholz</th>
                          </>
                        )}
                        <th className="p-3 text-right pr-4">Win Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {overallStandings.map((st, idx) => {
                        const p = tournament.participants.find(part => part.id === st.participantId);
                        const played = st.played !== undefined ? st.played : (st.wins + (st.losses || 0) + (st.ties || 0));
                        const wins = st.wins || 0;
                        const losses = st.losses || 0;
                        const winRate = played > 0 ? Math.round((wins / played) * 100) : 0;
                        const name = st.name || p?.name || "Unknown Competitor";

                        let borderClass = "hover:bg-slate-900/20";
                        let badgeElement = null;

                        if (tournament.format === TournamentFormat.ROUND_ROBIN) {
                          const prom = tournament.promotedSlots ?? 2;
                          const play = tournament.playoffSlots ?? 4;
                          const releg = tournament.relegatedSlots ?? 2;
                          const total = overallStandings.length;

                          if (idx < prom) {
                            borderClass = "border-l-4 border-l-emerald-500 bg-emerald-500/5 hover:bg-emerald-500/10";
                            badgeElement = (
                              <span className="px-1.5 py-0.5 text-[8px] font-mono font-black uppercase tracking-wider bg-emerald-950 text-emerald-400 border border-emerald-800/30 rounded shrink-0">
                                Promoted
                              </span>
                            );
                          } else if (idx < prom + play) {
                            borderClass = "border-l-4 border-l-blue-500 bg-blue-500/5 hover:bg-blue-500/10";
                            badgeElement = (
                              <span className="px-1.5 py-0.5 text-[8px] font-mono font-black uppercase tracking-wider bg-blue-950 text-blue-400 border border-blue-800/30 rounded shrink-0">
                                Playoff
                              </span>
                            );
                          } else if (idx >= total - releg && total > prom + play) {
                            borderClass = "border-l-4 border-l-rose-500 bg-rose-500/5 hover:bg-rose-500/10";
                            badgeElement = (
                              <span className="px-1.5 py-0.5 text-[8px] font-mono font-black uppercase tracking-wider bg-rose-950 text-rose-400 border border-rose-800/30 rounded shrink-0">
                                Relegated
                              </span>
                            );
                          }
                        }

                        return (
                          <tr key={st.participantId || idx} className={`text-xs text-slate-300 transition-all ${borderClass}`}>
                            <td className="p-3 pl-4 font-mono font-bold text-slate-400">
                              {formatPlacementLabel(st, overallStandings)}
                            </td>
                            <td className="p-3 font-semibold text-slate-100 flex items-center gap-1.5 flex-wrap">
                              {idx === 0 && <Award className="w-4 h-4 text-amber-400 shrink-0" />}
                              {idx === 1 && <Medal className="w-4 h-4 text-slate-300 shrink-0" />}
                              {idx === 2 && <Medal className="w-4 h-4 text-orange-400 shrink-0" />}
                              {onViewProfile && p ? (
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
                                  className="hover:underline hover:text-blue-400 font-bold text-slate-100 text-left focus:outline-none cursor-pointer"
                                >
                                  {name}
                                </a>
                              ) : (
                                <span>{name}</span>
                              )}
                              {badgeElement}
                              {st.tiebreakReason && (
                                <span className="px-1.5 py-0.5 text-[9px] font-mono bg-slate-900 text-slate-400 rounded border border-slate-800" title={`Resolved by ${st.tiebreakReason}`}>
                                  {st.tiebreakReason}
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono text-slate-400">
                              {played}
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-emerald-400">
                              {wins}
                            </td>
                            <td className="p-3 text-center font-mono text-rose-400">
                              {losses}
                            </td>
                            {tournament.format === TournamentFormat.SWISS && (
                              <>
                                <td className="p-3 text-center font-mono text-blue-400 font-extrabold">
                                  {st.matchPoints || 0}
                                </td>
                                <td className="p-3 text-center font-mono text-purple-400">
                                  {st.buchholz?.toFixed(1) || "0.0"}
                                </td>
                              </>
                            )}
                            <td className="p-3 text-right pr-4 font-mono text-slate-300 font-bold">
                              {winRate}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Analytics Summary Panel (Right side) */}
          <div className="space-y-6">
            <div className="bg-slate-950 border border-slate-800 p-5 rounded-2xl text-left space-y-4 shadow-lg">
              <h3 className="text-xs font-bold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider font-mono">
                Standings Analysis
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Rankings are updated dynamically as soon as match scores are submitted. 
                For elimination formats, rank is determined by the elimination round and final podium matches.
              </p>
              <div className="border-t border-slate-900 pt-3 space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-mono">Total Competitors:</span>
                  <span className="font-semibold text-slate-300">{tournament.participants.length}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-mono">Status:</span>
                  <span className={`font-semibold px-2 py-0.5 rounded text-[10px] uppercase font-mono ${
                    tournament.status === TournamentStatus.COMPLETED
                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      : "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                  }`}>
                    {tournament.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'matrix' && (
        <div className="space-y-8 animate-fadeIn" id="admin-tab-matrix">
          {tournament.groups && tournament.groups.length > 0 ? (
            groupsToRender.map(g => {
              const groupStandings = groupStandingsMap[g.id] || [];
              return (
                <div key={g.id} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Grid / Matrix Column */}
                  <div className="xl:col-span-8">
                    <RoundRobinMatrix
                      tournament={tournament}
                      group={g}
                      onMatchClick={(m) => onMatchClick?.(m)}
                      isCompact={density === 'compact'}
                    />
                  </div>
                  
                  {/* Compact Standings Column */}
                  <div className="xl:col-span-4 bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4 shadow-lg">
                    <div className="border-b border-slate-900 pb-2.5 flex justify-between items-center">
                      <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-sans flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500"></span>
                        {g.name} Compact Standings
                      </h3>
                    </div>
                    
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-900 bg-slate-900/40 text-slate-500 text-[9px] font-bold uppercase tracking-wider">
                            <th className="py-2 px-2.5 w-10">#</th>
                            <th className="py-2 px-2">Competitor</th>
                            <th className="py-2 px-2 text-center w-16">W-D-L</th>
                            <th className="py-2 px-2.5 text-right w-12">PTS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900">
                          {groupStandings.map((st, idx) => {
                            const rank = idx + 1;
                            const p = tournament.participants.find(part => part.id === st.id);
                            return (
                              <tr key={st.id} className="hover:bg-slate-900/10 text-xs text-slate-300">
                                <td className="py-2 px-2.5 font-mono font-bold text-slate-400">
                                  {rank}
                                </td>
                                <td className="py-2 px-2 font-semibold text-slate-100 truncate max-w-[120px]" title={st.name}>
                                  {onViewProfile && p ? (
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
                                      className="hover:underline hover:text-blue-400 font-bold text-slate-100 text-left focus:outline-none cursor-pointer"
                                    >
                                      {st.name}
                                    </a>
                                  ) : (
                                    <span>{st.name}</span>
                                  )}
                                </td>
                                <td className="py-2 px-2 text-center font-mono text-slate-400 text-[11px]">
                                  {st.wins}-{st.draws}-{st.losses}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono text-blue-400 font-extrabold text-[11px]">
                                  {st.points}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Overall matrix */}
              <div className="xl:col-span-8">
                <RoundRobinMatrix
                  tournament={tournament}
                  onMatchClick={(m) => onMatchClick?.(m)}
                  isCompact={density === 'compact'}
                />
              </div>
              
              {/* Overall compact standings */}
              <div className="xl:col-span-4 bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4 shadow-lg">
                <div className="border-b border-slate-900 pb-2.5">
                  <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500"></span>
                    Tournament Compact Standings
                  </h3>
                </div>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-900 bg-slate-900/40 text-slate-500 text-[9px] font-bold uppercase tracking-wider">
                        <th className="py-2 px-2.5 w-10">#</th>
                        <th className="py-2 px-2">Competitor</th>
                        <th className="py-2 px-2 text-center w-16">W-D-L</th>
                        <th className="py-2 px-2.5 text-right w-12">Win %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {overallStandings.map((st, idx) => {
                        const rank = idx + 1;
                        const p = tournament.participants.find(part => part.id === st.participantId);
                        const played = st.played !== undefined ? st.played : (st.wins + (st.losses || 0) + (st.ties || 0));
                        const wins = st.wins || 0;
                        const losses = st.losses || 0;
                        const draws = st.ties || 0;
                        const winRate = played > 0 ? Math.round((wins / played) * 100) : 0;
                        const name = st.name || p?.name || "Unknown Competitor";
                        
                        return (
                          <tr key={st.participantId || idx} className="hover:bg-slate-900/10 text-xs text-slate-300">
                            <td className="py-2 px-2.5 font-mono font-bold text-slate-400">
                              {rank}
                            </td>
                            <td className="py-2 px-2 font-semibold text-slate-100 truncate max-w-[120px]" title={name}>
                              {onViewProfile && p ? (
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
                                  className="hover:underline hover:text-blue-400 font-bold text-slate-100 text-left focus:outline-none cursor-pointer"
                                >
                                  {name}
                                </a>
                              ) : (
                                <span>{name}</span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-center font-mono text-slate-400 text-[11px]">
                              {wins}-{draws}-{losses}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-blue-400 font-extrabold text-[11px]">
                              {winRate}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'fixtures' && (
        <div className="space-y-6 animate-fadeIn text-left" id="admin-tab-fixtures">
          {stagesData.length === 0 || stagesData.every(s => s.groups.every(g => g.rounds.every(r => r.matches.length === 0))) ? (
            <div className="p-8 border border-dashed border-slate-800 rounded-2xl text-center text-slate-500 text-xs flex flex-col items-center gap-2">
              <Calendar className="w-8 h-8 text-slate-500" />
              <div>No fixtures found for this stage.</div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* DESKTOP/TABLET TABLE VIEW */}
              <div className="hidden md:block space-y-8">
                {stagesData.map((stageSec, sIdx) => (
                  <div key={sIdx} className="space-y-6">
                    {/* Stage Title Header */}
                    {stagesData.length > 1 && (
                      <div className="flex items-center gap-2 bg-slate-900/40 px-4 py-2.5 rounded-xl border border-slate-800">
                        <Layers className="w-4 h-4 text-blue-400" />
                        <h2 className="text-xs font-mono font-black uppercase tracking-widest text-slate-200">
                          {stageSec.stageName}
                        </h2>
                      </div>
                    )}

                    {stageSec.groups.map((groupSec, gIdx) => (
                      <div key={gIdx} className="bg-slate-950/60 rounded-2xl border border-slate-900 overflow-hidden shadow-xl">
                        {/* Group Title bar */}
                        <div className="flex items-center justify-between bg-slate-950/90 border-b border-slate-900 px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <div className="h-5 w-1 bg-blue-500 rounded-full"></div>
                            <h3 className="text-sm font-black text-slate-100 tracking-wide font-sans">
                              {groupSec.groupName}
                            </h3>
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                            {groupSec.rounds.reduce((acc, r) => acc + r.matches.length, 0)} Total Matches
                          </span>
                        </div>

                        {/* Dense Fixtures Table */}
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-left">
                            <thead>
                              <tr className="border-b border-slate-900 bg-slate-950/40">
                                <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400 w-20`}>Round</th>
                                <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400`}>Player/Team A</th>
                                <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400 text-center w-28`}>Score</th>
                                <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400`}>Player/Team B</th>
                                <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400 w-32`}>Status</th>
                                <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400 w-36`}>Scheduled Time</th>
                                {!isOnline && (
                                  <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400 w-32`}>Resource</th>
                                )}
                                <th className={`${density === 'compact' ? 'py-1.5 px-3 text-[10px]' : 'py-2.5 px-4 text-xs'} font-mono uppercase tracking-wider font-extrabold text-slate-400 text-right w-28`}>Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-900/45">
                              {groupSec.rounds.map((roundSec, rIdx) => (
                                <React.Fragment key={rIdx}>
                                  {/* Round Header as Table Subheading Row */}
                                  <tr className="bg-slate-900/10 border-b border-slate-900/50">
                                    <td colSpan={isOnline ? 7 : 8} className="py-2 px-4 bg-slate-900/15">
                                      <span className="text-[10px] font-mono font-extrabold text-blue-400 uppercase tracking-widest bg-blue-950/25 px-2 py-0.5 rounded border border-blue-900/20">
                                        {roundSec.roundName}
                                      </span>
                                    </td>
                                  </tr>

                                  {roundSec.matches.map((m) => {
                                    const isCompleted = m.status === MatchStatus.COMPLETED;
                                    const isLive = m.status === MatchStatus.LIVE;
                                    const isReady = m.status === MatchStatus.READY;
                                    const isScheduled = m.status === MatchStatus.SCHEDULED;

                                    const isWinnerA = isCompleted && m.winnerId === m.playerAId;
                                    const isWinnerB = isCompleted && m.winnerId === m.playerBId;

                                    const shortRound = `R${m.roundNumber}`;

                                    // Contextual action configs for Organizer actions
                                    let actionLabel = "View";
                                    let actionClass = "bg-slate-850 hover:bg-slate-800 text-slate-300 border border-slate-800";

                                    if (isReady) {
                                      actionLabel = "Start";
                                      actionClass = "bg-blue-700 hover:bg-blue-800 text-white shadow shadow-blue-900/20";
                                    } else if (isScheduled) {
                                      actionLabel = "Schedule";
                                      actionClass = "bg-purple-600 hover:bg-purple-700 text-white shadow shadow-purple-900/20";
                                    } else if (isLive) {
                                      actionLabel = "View Result";
                                      actionClass = "bg-rose-700 hover:bg-rose-800 text-white shadow shadow-rose-900/20 animate-pulse";
                                    } else if (isCompleted) {
                                      actionLabel = "View Result";
                                      actionClass = "bg-slate-900 hover:bg-slate-850 text-slate-400 border border-slate-850";
                                    }

                                    const cellPadding = density === 'compact' ? 'py-1 px-3 text-[11px]' : 'py-3 px-4 text-xs';

                                    return (
                                      <tr
                                        key={m.id}
                                        onClick={() => onMatchClick?.(m)}
                                        className="hover:bg-slate-900/25 transition cursor-pointer group"
                                      >
                                        {/* Round Code */}
                                        <td className={`${cellPadding} font-mono font-bold text-slate-500`}>
                                          {shortRound}
                                        </td>

                                        {/* Player/Team A */}
                                        <td className={`${cellPadding} font-sans`}>
                                          <div className="flex items-center gap-2 max-w-[160px] truncate">
                                            <div className={`w-5 h-5 rounded bg-slate-950 border border-slate-850 flex items-center justify-center font-bold text-[9px] text-slate-500 font-mono flex-shrink-0 ${isWinnerA ? 'border-emerald-500/50 bg-emerald-950/20 text-emerald-400' : ''}`}>
                                              {m.playerAName ? m.playerAName.charAt(0).toUpperCase() : '?'}
                                            </div>
                                            <span className={`font-bold truncate ${isWinnerA ? 'text-emerald-400 font-extrabold' : 'text-slate-300'}`}>
                                              {m.playerAName || m.placeholderA || 'TBD'}
                                            </span>
                                          </div>
                                        </td>

                                        {/* Score / Center Action Badge */}
                                        <td className={`${cellPadding} text-center`}>
                                          {isCompleted ? (
                                            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-850 text-[10.5px] font-mono font-black text-blue-400 shadow-inner">
                                              <span className={isWinnerA ? 'text-emerald-400' : ''}>{m.scoreA}</span>
                                              <span className="text-slate-500 text-[9px] font-sans">-</span>
                                              <span className={isWinnerB ? 'text-emerald-400' : ''}>{m.scoreB}</span>
                                            </div>
                                          ) : isLive ? (
                                            <span className="text-[8.5px] font-mono font-black text-rose-400 animate-pulse bg-rose-950/25 px-1.5 py-0.5 rounded border border-rose-900/30">LIVE</span>
                                          ) : (
                                            <span className="text-[9px] font-mono font-bold text-slate-500 px-1 py-0.5 rounded border border-slate-850/50 bg-slate-950/20">VS</span>
                                          )}
                                        </td>

                                        {/* Player/Team B */}
                                        <td className={`${cellPadding} font-sans`}>
                                          <div className="flex items-center gap-2 max-w-[160px] truncate">
                                            <span className={`font-bold truncate ${isWinnerB ? 'text-emerald-400 font-extrabold' : 'text-slate-300'}`}>
                                              {m.playerBName || m.placeholderB || 'TBD'}
                                            </span>
                                            <div className={`w-5 h-5 rounded bg-slate-950 border border-slate-850 flex items-center justify-center font-bold text-[9px] text-slate-500 font-mono flex-shrink-0 ${isWinnerB ? 'border-emerald-500/50 bg-emerald-950/20 text-emerald-400' : ''}`}>
                                              {m.playerBName ? m.playerBName.charAt(0).toUpperCase() : '?'}
                                            </div>
                                          </div>
                                        </td>

                                        {/* Status Badge */}
                                        <td className={cellPadding}>
                                          <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-black uppercase tracking-wider border ${
                                            isLive
                                              ? 'bg-rose-500/10 text-rose-400 border-rose-500/20 animate-pulse'
                                              : isCompleted
                                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                              : isReady
                                              ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                              : isScheduled
                                              ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                              : 'bg-slate-950 text-slate-500 border-slate-900'
                                          }`}>
                                            {m.status}
                                          </span>
                                        </td>

                                        {/* Time */}
                                        <td className={`${cellPadding} text-slate-300 font-sans`}>
                                          {m.time ? (
                                            <div className="flex items-center gap-1 text-[10px]">
                                              <Clock className="w-3.5 h-3.5 text-slate-500" />
                                              <span className="font-semibold">{m.time}</span>
                                            </div>
                                          ) : (
                                            <span className="text-slate-500 italic">—</span>
                                          )}
                                        </td>

                                        {/* Resource */}
                                        {!isOnline && (
                                          <td className={`${cellPadding} text-slate-300 font-mono font-semibold`}>
                                            {m.resource || <span className="text-slate-500 italic">—</span>}
                                          </td>
                                        )}

                                        {/* Interactive Contextual Actions */}
                                        <td className={`${cellPadding} text-right`}>
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onMatchClick?.(m);
                                            }}
                                            className={`px-2.5 py-0.5 rounded text-[9px] font-bold font-sans transition-all duration-250 cursor-pointer ${actionClass}`}
                                          >
                                            {actionLabel}
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </React.Fragment>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* MOBILE CARDS VIEW */}
              <div className="block md:hidden space-y-8">
                {stagesData.map((stageSec, sIdx) => (
                  <div key={sIdx} className="space-y-6">
                    {stagesData.length > 1 && (
                      <div className="flex items-center gap-1.5 bg-slate-900/40 px-3 py-2 rounded-xl border border-slate-800">
                        <Layers className="w-3.5 h-3.5 text-blue-400" />
                        <h2 className="text-[10px] font-mono font-black uppercase tracking-wider text-slate-200">
                          {stageSec.stageName}
                        </h2>
                      </div>
                    )}

                    {stageSec.groups.map((groupSec, gIdx) => (
                      <div key={gIdx} className="space-y-4 bg-slate-950/40 p-4 rounded-xl border border-slate-900/80">
                        {/* Group Header */}
                        <div className="flex items-center gap-2 pb-1.5 border-b border-slate-900">
                          <div className="h-4 w-1 bg-blue-500 rounded-full"></div>
                          <h3 className="text-xs font-black text-slate-200 tracking-wide font-sans">
                            {groupSec.groupName}
                          </h3>
                        </div>

                        {/* Rounds in this Group */}
                        <div className="space-y-6">
                          {groupSec.rounds.map((roundSec, rIdx) => (
                            <div key={rIdx} className="space-y-2.5">
                              <span className="text-[9.5px] font-mono font-extrabold text-blue-400 uppercase tracking-widest bg-blue-950/20 px-2 py-0.5 rounded border border-blue-900/20">
                                {roundSec.roundName}
                              </span>

                              {/* Matches Grid/List */}
                              <div className="grid grid-cols-1 gap-3">
                                {roundSec.matches.map((m) => {
                                  const isCompleted = m.status === MatchStatus.COMPLETED;
                                  const isLive = m.status === MatchStatus.LIVE;
                                  const isReady = m.status === MatchStatus.READY;
                                  const isScheduled = m.status === MatchStatus.SCHEDULED;

                                  return (
                                    <div
                                      key={m.id}
                                      onClick={() => onMatchClick?.(m)}
                                      className={`relative bg-slate-900/40 border border-slate-800/80 hover:border-blue-500/50 p-3.5 rounded-lg transition-all duration-200 cursor-pointer text-left flex flex-col justify-between gap-2 shadow ${
                                        density === 'compact' ? 'py-2 px-2.5 gap-1.5' : ''
                                      }`}
                                    >
                                      {/* Match card top info bar */}
                                      <div className="flex items-center justify-between border-b border-slate-850 pb-1.5">
                                        <span className="text-[8px] font-mono font-bold tracking-wider text-slate-500 uppercase flex items-center gap-1">
                                          <Clock className="w-2.5 h-2.5 text-blue-400" /> Match #{m.id.split('-').pop() || m.id}
                                        </span>
                                        <span className={`px-1.5 py-0.5 rounded text-[7.5px] font-mono font-black uppercase tracking-widest border ${
                                          isLive
                                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/20 animate-pulse'
                                            : isCompleted
                                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                            : isReady
                                            ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                            : isScheduled
                                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                            : 'bg-slate-950 text-slate-500 border-slate-900'
                                        }`}>
                                          {m.status}
                                        </span>
                                      </div>

                                      {/* Competitors row */}
                                      <div className="flex items-center justify-between gap-2.5 py-0.5">
                                        {/* Player A */}
                                        <div className="flex-1 flex items-center gap-1.5 min-w-0">
                                          <div className="w-5 h-5 rounded bg-slate-950 border border-slate-800 flex items-center justify-center font-bold text-[10px] text-slate-400 font-mono flex-shrink-0">
                                            {m.playerAName ? m.playerAName.charAt(0).toUpperCase() : '?'}
                                          </div>
                                          <span className={`text-[11px] font-bold truncate ${m.winnerId === m.playerAId ? 'text-emerald-400 font-extrabold' : 'text-slate-300'}`}>
                                            {m.playerAName || m.placeholderA || 'TBD'}
                                          </span>
                                        </div>

                                        {/* Scores / VS */}
                                        <div className="flex items-center justify-center px-0.5 flex-shrink-0">
                                          {isCompleted ? (
                                            <div className="bg-slate-950 border border-slate-800 px-2 py-0.5 rounded font-mono text-[10.5px] font-black text-blue-400 flex items-center gap-1 shadow-inner">
                                              <span className={m.winnerId === m.playerAId ? 'text-emerald-400 font-extrabold' : ''}>{m.scoreA}</span>
                                              <span className="text-slate-500 text-[9px] font-sans">-</span>
                                              <span className={m.winnerId === m.playerBId ? 'text-emerald-400 font-extrabold' : ''}>{m.scoreB}</span>
                                            </div>
                                          ) : isLive ? (
                                            <span className="text-[8px] font-mono font-black text-rose-400 animate-pulse bg-rose-950/20 px-1 py-0.5 rounded border border-rose-900/20">LIVE</span>
                                          ) : (
                                            <span className="text-[8px] font-mono font-bold text-slate-500 px-1 py-0.5 rounded border border-slate-850 bg-slate-950/20">VS</span>
                                          )}
                                        </div>

                                        {/* Player B */}
                                        <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0 text-right">
                                          <span className={`text-[11px] font-bold truncate ${m.winnerId === m.playerBId ? 'text-emerald-400 font-extrabold' : 'text-slate-300'}`}>
                                            {m.playerBName || m.placeholderB || 'TBD'}
                                          </span>
                                          <div className="w-5 h-5 rounded bg-slate-950 border border-slate-800 flex items-center justify-center font-bold text-[10px] text-slate-400 font-mono flex-shrink-0">
                                            {m.playerBName ? m.playerBName.charAt(0).toUpperCase() : '?'}
                                          </div>
                                        </div>
                                      </div>

                                      {/* Scheduled details / footer */}
                                      {m.time || (!isOnline && m.resource) ? (
                                        <div className="flex flex-wrap items-center gap-2 text-[8.5px] text-slate-400 bg-slate-950/50 px-2 py-1 rounded border border-slate-850/30">
                                          {m.time && (
                                            <span className="flex items-center gap-1 font-sans">
                                              <Clock className="w-2.5 h-2.5 text-slate-500" /> <strong>{m.time}</strong>
                                            </span>
                                          )}
                                          {!isOnline && m.resource && (
                                            <span className="font-mono bg-slate-900 px-1 rounded text-slate-400">{m.resource}</span>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="text-[8.5px] text-slate-500 italic">Tap to schedule or record result</div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
