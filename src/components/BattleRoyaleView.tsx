import React from "react";
import { 
  Match, 
  Tournament, 
  TournamentStatus, 
  Participant, 
  MatchStatus, 
  UserProfile 
} from "../types";
import { 
  Award, 
  Medal, 
  Gamepad2, 
  Trophy, 
  Info,
  Activity,
  Skull,
  TrendingUp,
  Target
} from "lucide-react";
import { getFinalPlacements } from "../utils/tournamentEngine";
import { BracketMatchCard } from "./BracketView";

interface BattleRoyaleViewProps {
  tournament: Tournament;
  onMatchClick: (match: Match) => void;
  isOrganizer: boolean;
  onViewProfile?: (id: string, type: 'player' | 'team', nameFallback?: string, matchContext?: any) => void;
  currentUser?: UserProfile | null;
}

export const BattleRoyaleView: React.FC<BattleRoyaleViewProps> = ({
  tournament,
  onMatchClick,
  isOrganizer,
  onViewProfile,
  currentUser = null
}) => {
  const [activeTab, setActiveTab] = React.useState<string>('leaderboard');
  const [briefHighlightMatchId, setBriefHighlightMatchId] = React.useState<string | null>(null);

  const { rounds = [], status, participants = [] } = tournament;

  // Compute standings using tournamentEngine
  const standings = React.useMemo(() => {
    return getFinalPlacements(tournament) || [];
  }, [tournament]);

  // Flatten matches across all rounds for Battle Royale display
  const allMatches = React.useMemo(() => {
    const list: Match[] = [];
    rounds.forEach(r => {
      (r.matches || []).forEach(m => {
        list.push(m);
      });
    });
    // Sort matches by roundNumber, then by matchIndex
    return list.sort((a, b) => {
      if (a.roundNumber !== b.roundNumber) return a.roundNumber - b.roundNumber;
      return a.matchIndex - b.matchIndex;
    });
  }, [rounds]);

  // Find if user has a match in the tournament to highlight
  const myMatchInfo = React.useMemo(() => {
    if (!currentUser) return null;
    
    let foundMatch: Match | null = null;
    let matchIdx = 0;

    for (let i = 0; i < allMatches.length; i++) {
      const match = allMatches[i];
      const isPlayerA = match.playerAId === currentUser.id || match.playerAName === currentUser.username;
      const isPlayerB = match.playerBId === currentUser.id || match.playerBName === currentUser.username;
      if (isPlayerA || isPlayerB) {
        if (!foundMatch || match.status === MatchStatus.LIVE || match.status === MatchStatus.READY) {
          foundMatch = match;
          matchIdx = i + 1;
        }
      }
    }
    return foundMatch ? { match: foundMatch, index: matchIdx } : null;
  }, [allMatches, currentUser]);

  const handleFindMyMatch = () => {
    if (!myMatchInfo) return;
    setActiveTab(`match-${myMatchInfo.index}`);
    setTimeout(() => {
      const card = document.getElementById(`match-card-${myMatchInfo.match.id}`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setBriefHighlightMatchId(myMatchInfo.match.id);
        setTimeout(() => setBriefHighlightMatchId(null), 3000);
      }
    }, 150);
  };

  const isSetupOrEmpty = status === TournamentStatus.SETUP || allMatches.length === 0;

  if (isSetupOrEmpty) {
    return (
      <div className="p-12 border border-dashed border-slate-800 rounded-3xl bg-slate-900/10 text-center max-w-2xl mx-auto my-6 flex flex-col items-center gap-4 animate-fadeIn" id="br-empty-state">
        <Trophy className="w-12 h-12 text-blue-500 animate-pulse" />
        <div>
          <h3 className="text-sm font-extrabold text-slate-200 tracking-tight">Battle Royale Pool Pending</h3>
          <p className="text-xs text-slate-500 font-sans mt-1.5 max-w-md leading-relaxed">
            Battle Royale matches and leaderboard will generate once the tournament begins. The organizer is currently finalizing the players list.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn" id="battle-royale-viewport">
      
      {/* Navigation Header */}
      <div className="sticky top-[53px] z-30 bg-slate-950/95 backdrop-blur-md border border-slate-850 p-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
        
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1 max-w-full">
          <button
            onClick={() => setActiveTab('leaderboard')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border shrink-0 cursor-pointer ${
              activeTab === 'leaderboard'
                ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                : "text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-900/50"
            }`}
            id="br-tab-leaderboard"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Leaderboard</span>
          </button>
          
          {allMatches.map((match, idx) => (
            <button
              key={match.id}
              onClick={() => setActiveTab(`match-${idx + 1}`)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border shrink-0 cursor-pointer ${
                activeTab === `match-${idx + 1}`
                  ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                  : "text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-900/50"
              }`}
              id={`br-tab-match-${idx + 1}`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Match {idx + 1}</span>
            </button>
          ))}
        </div>

        {/* Find My Match Button */}
        {currentUser && myMatchInfo && (
          <button
            onClick={handleFindMyMatch}
            className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-xs rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
            id="br-find-my-match-btn"
          >
            <Activity className="h-3.5 w-3.5 shrink-0 text-white animate-pulse" />
            <span>Find My Match</span>
          </button>
        )}
      </div>

      {/* Tab Contents */}
      {activeTab === 'leaderboard' ? (
        
        /* LEADERBOARD TAB */
        <div className="space-y-6" id="br-leaderboard-pane">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-900/35 border border-slate-850 p-4 rounded-2xl">
              <span className="text-[10px] font-bold font-mono text-slate-500 uppercase tracking-wider block">Format</span>
              <span className="text-sm font-extrabold text-slate-200 block mt-1">Battle Royale</span>
            </div>
            <div className="bg-slate-900/35 border border-slate-850 p-4 rounded-2xl">
              <span className="text-[10px] font-bold font-mono text-slate-500 uppercase tracking-wider block">Total Combatants</span>
              <span className="text-sm font-extrabold text-slate-200 block mt-1">{participants.length} Players</span>
            </div>
            <div className="bg-slate-900/35 border border-slate-850 p-4 rounded-2xl">
              <span className="text-[10px] font-bold font-mono text-slate-500 uppercase tracking-wider block">Completed Arena Games</span>
              <span className="text-sm font-extrabold text-slate-200 block mt-1">
                {allMatches.filter(m => m.status === MatchStatus.COMPLETED).length} / {allMatches.length}
              </span>
            </div>
            <div className="bg-slate-900/35 border border-slate-850 p-4 rounded-2xl">
              <span className="text-[10px] font-bold font-mono text-slate-500 uppercase tracking-wider block">Arena Status</span>
              <span className={`text-sm font-extrabold block mt-1 ${status === TournamentStatus.COMPLETED ? "text-emerald-400" : "text-blue-400"}`}>
                {status === TournamentStatus.COMPLETED ? "Concluded" : "Live War Zone"}
              </span>
            </div>
          </div>

          {/* Standings Table */}
          <div className="border border-slate-850 bg-slate-900/20 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-sans whitespace-nowrap">
                <thead>
                  <tr className="border-b border-slate-850 bg-slate-950/60 font-mono text-[10px] text-slate-400 uppercase">
                    <th className="p-3.5 pl-5 w-16">Rank</th>
                    <th className="p-3.5">Player / Team</th>
                    <th className="p-3.5 text-center w-24">Played</th>
                    <th className="p-3.5 text-center w-24">Record (W-L-D)</th>
                    <th className="p-3.5 text-right pr-5 w-24">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/80">
                  {standings.map((st, idx) => {
                    const participant = participants.find(p => p.id === st.participantId);
                    const playedCount = st.played !== undefined ? st.played : ((st.wins || 0) + (st.losses || 0) + (st.ties || 0));
                    const winRecord = st.wins || 0;
                    const lossRecord = st.losses || 0;
                    const tieRecord = st.ties || 0;
                    const name = st.name || participant?.name || "Unknown Competitor";
                    
                    const isChampion = idx === 0;
                    const isRunnerUp = idx === 1;
                    const isThird = idx === 2;

                    return (
                      <tr key={st.participantId || idx} className="hover:bg-slate-900/35 transition text-slate-300">
                        <td className="p-3.5 pl-5 font-mono font-bold">
                          <div className="flex items-center gap-1.5">
                            {isChampion && <Award className="w-4 h-4 text-amber-400 shrink-0" />}
                            {isRunnerUp && <Medal className="w-4 h-4 text-slate-300 shrink-0" />}
                            {isThird && <Medal className="w-4 h-4 text-amber-400 shrink-0" />}
                            <span className={isChampion ? "text-amber-400 font-extrabold" : "text-slate-400"}>
                              #{idx + 1}
                            </span>
                          </div>
                        </td>

                        <td className="p-3.5 font-bold text-slate-100">
                          {onViewProfile && participant ? (
                            <a
                              href={`/${tournament.type === "Team" ? "teams" : "players"}/${participant.id}`}
                              onClick={(e) => {
                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                  e.preventDefault();
                                  onViewProfile(participant.id, tournament.type === "Team" ? "team" : "player", participant.name);
                                }
                              }}
                              className="hover:underline hover:text-blue-400 font-bold text-slate-100 text-left cursor-pointer transition focus:outline-none"
                            >
                              {name}
                            </a>
                          ) : (
                            <span>{name}</span>
                          )}
                        </td>

                        <td className="p-3.5 text-center font-mono text-slate-400">
                          {playedCount}
                        </td>

                        <td className="p-3.5 text-center font-mono">
                          <span className="text-emerald-400 font-bold">{winRecord}W</span>
                          <span className="text-slate-500 mx-1">-</span>
                          <span className="text-rose-400 font-bold">{lossRecord}L</span>
                          {tieRecord > 0 && (
                            <>
                              <span className="text-slate-500 mx-1">-</span>
                              <span className="text-blue-400">{tieRecord}D</span>
                            </>
                          )}
                        </td>

                        <td className="p-3.5 text-right pr-5 font-mono font-extrabold text-blue-400 text-xs">
                          {st.matchPoints || 0} <span className="text-[10px] font-normal text-slate-500">pts</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            
            <div className="bg-slate-950/70 p-3.5 border-t border-slate-850 flex items-center gap-2 text-[11px] text-slate-500">
              <Info className="h-4 w-4 text-blue-400 shrink-0" />
              <p className="font-sans">
                Rankings in Battle Royale are based on aggregate points accrued from placements and elimination bonuses in matches.
              </p>
            </div>
          </div>
        </div>
      ) : (
        
        /* MATCH DETAILS & PLACEMENT SUMMARY TAB */
        (() => {
          const matchIdx = parseInt(activeTab.replace("match-", ""), 10) - 1;
          const match = allMatches[matchIdx];
          if (!match) return null;

          const scoreRule = tournament.scoreRule || "BEST_OF_SERIES";
          const res = match.structuredResult?.placement;

          return (
            <div className="space-y-6 animate-fadeIn" id={`br-match-${matchIdx + 1}-pane`}>
              
              {/* Match Header */}
              <div className="bg-slate-900/35 border border-slate-850 px-5 py-4 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="text-left space-y-1">
                  <span className="text-[10px] font-bold font-mono text-blue-400 uppercase tracking-wider">
                    Game Match #{matchIdx + 1} ({match.roundName})
                  </span>
                  <h3 className="text-base font-extrabold text-slate-100 font-sans tracking-tight">
                    Placement Summary & Battle Stats
                  </h3>
                  <p className="text-xs text-slate-400 font-sans">
                    View individual survival ranks, elimination targets, and score details.
                  </p>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs text-slate-400">
                  <span className="bg-slate-950/60 border border-slate-850 px-3 py-1.5 rounded-xl">
                    Status: <span className={match.status === MatchStatus.COMPLETED ? "text-emerald-400 font-bold" : "text-blue-400 font-bold"}>{match.status}</span>
                  </span>
                </div>
              </div>

              {/* Main Content Split: Placement Summary on left, Match Card on right */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Placement Summaries Panel */}
                <div className="lg:col-span-7 bg-slate-900/10 border border-slate-850 rounded-2xl p-5 space-y-5">
                  <div className="flex items-center gap-2 border-b border-slate-850 pb-3">
                    <TrendingUp className="h-4 w-4 text-blue-400" />
                    <h4 className="text-xs font-bold text-slate-300 font-mono tracking-wider uppercase">
                      Placement Summaries
                    </h4>
                  </div>

                  {res ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Participant A Placement info */}
                      <div className="p-4 rounded-xl border border-slate-850 bg-slate-950/40 text-left space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-500 font-mono tracking-wide uppercase">COMPETITOR A</span>
                          <span className="text-[10px] bg-slate-900 text-slate-400 px-2 py-0.5 rounded-md font-mono">
                            {match.playerAId ? "Registered" : "Placeholder"}
                          </span>
                        </div>
                        
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-extrabold text-slate-100 truncate">{match.playerAName || "TBD Player A"}</h4>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-900">
                          <div className="bg-slate-900/60 p-2 rounded-lg text-center">
                            <span className="text-[9px] font-bold text-slate-500 font-mono block">SURVIVAL RANK</span>
                            <span className="text-sm font-black text-amber-400">#{res.placementA}</span>
                          </div>
                          <div className="bg-slate-900/60 p-2 rounded-lg text-center">
                            <span className="text-[9px] font-bold text-slate-500 font-mono block">ELIMINATIONS</span>
                            <span className="text-sm font-black text-rose-400 flex items-center justify-center gap-1">
                              <Skull className="h-3.5 w-3.5" />
                              {res.killsA}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Participant B Placement info */}
                      <div className="p-4 rounded-xl border border-slate-850 bg-slate-950/40 text-left space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-500 font-mono tracking-wide uppercase">COMPETITOR B</span>
                          <span className="text-[10px] bg-slate-900 text-slate-400 px-2 py-0.5 rounded-md font-mono">
                            {match.playerBId ? "Registered" : "Placeholder"}
                          </span>
                        </div>
                        
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-extrabold text-slate-100 truncate">{match.playerBName || "TBD Player B"}</h4>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-900">
                          <div className="bg-slate-900/60 p-2 rounded-lg text-center">
                            <span className="text-[9px] font-bold text-slate-500 font-mono block">SURVIVAL RANK</span>
                            <span className="text-sm font-black text-amber-400">#{res.placementB}</span>
                          </div>
                          <div className="bg-slate-900/60 p-2 rounded-lg text-center">
                            <span className="text-[9px] font-bold text-slate-500 font-mono block">ELIMINATIONS</span>
                            <span className="text-sm font-black text-rose-400 flex items-center justify-center gap-1">
                              <Skull className="h-3.5 w-3.5" />
                              {res.killsB}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 border border-dashed border-slate-800 rounded-xl bg-slate-950/30 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
                      <Target className="h-8 w-8 text-slate-500 animate-pulse" />
                      <div>
                        <p className="text-xs font-bold text-slate-400">Combat Stats Pending</p>
                        <p className="text-[10px] text-slate-500 mt-0.5 font-sans leading-relaxed">
                          Placement rankings and elimination counts are entered by referees or coordinators when matches conclude.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Match Card Panel */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-slate-900/10 border border-slate-850 rounded-2xl p-5 space-y-4 text-left">
                    <div className="flex items-center gap-2 border-b border-slate-850 pb-3">
                      <Gamepad2 className="h-4 w-4 text-blue-400" />
                      <h4 className="text-xs font-bold text-slate-300 font-mono tracking-wider uppercase">
                        Interactive Match Card
                      </h4>
                    </div>

                    <div className="flex justify-center" id={`br-match-card-holder-${match.id}`}>
                      <BracketMatchCard
                        m={match}
                        scoreRule={scoreRule}
                        tournamentType={tournament.type}
                        format={tournament.format}
                        onMatchClick={onMatchClick}
                        onViewProfile={onViewProfile}
                        isOrganizer={isOrganizer}
                        tournament={tournament}
                        currentUser={currentUser}
                        briefHighlightMatchId={briefHighlightMatchId}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
};
