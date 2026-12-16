import React from "react";
import { Tournament, Match, Participant, Group, MatchStatus } from "../types";

interface RoundRobinMatrixProps {
  tournament: Tournament;
  onMatchClick: (match: Match) => void;
  group?: Group;
  isCompact?: boolean;
}

export const RoundRobinMatrix: React.FC<RoundRobinMatrixProps> = ({
  tournament,
  onMatchClick,
  group,
  isCompact = false
}) => {
  // Competitors list
  const competitors = React.useMemo(() => {
    if (group) {
      return tournament.participants.filter(p => group.participantIds.includes(p.id));
    }
    return tournament.participants;
  }, [tournament, group]);

  // All matches for this context
  const matches = React.useMemo(() => {
    if (group) {
      return group.rounds.flatMap(r => r.matches);
    }
    return tournament.rounds.flatMap(r => r.matches);
  }, [tournament, group]);

  const getCellContent = (row: Participant, col: Participant) => {
    if (row.id === col.id) {
      return {
        text: "-",
        subtext: "",
        className: "bg-slate-900/60 text-slate-500 cursor-not-allowed font-semibold text-center select-none",
        match: null,
        disabled: true
      };
    }

    // Direct match (row is A, col is B)
    let match = matches.find(m => m.playerAId === row.id && m.playerBId === col.id);
    let isReversed = false;

    if (!match) {
      // Reversed match (col is A, row is B)
      match = matches.find(m => m.playerAId === col.id && m.playerBId === row.id);
      if (match) {
        isReversed = true;
      }
    }

    if (!match) {
      return {
        text: "N/A",
        subtext: "No match",
        className: "bg-slate-950 text-slate-500 text-center text-[10px] font-mono",
        match: null,
        disabled: true
      };
    }

    // Score / status formatting
    if (match.status === MatchStatus.COMPLETED) {
      const scoreA = match.scoreA !== undefined ? match.scoreA : 0;
      const scoreB = match.scoreB !== undefined ? match.scoreB : 0;
      const text = isReversed ? `${scoreB}-${scoreA}` : `${scoreA}-${scoreB}`;
      
      const isWinner = match.winnerId === row.id;
      const isLoser = match.winnerId === col.id;
      let textClass = "text-slate-300";
      let bgClass = "bg-slate-900/40 hover:bg-slate-850/60";
      if (isWinner) {
        textClass = "text-emerald-400 font-extrabold";
        bgClass = "bg-emerald-950/20 hover:bg-emerald-950/30 border border-emerald-500/10";
      } else if (isLoser) {
        textClass = "text-rose-400 font-medium";
        bgClass = "bg-rose-950/10 hover:bg-rose-950/20 border border-rose-500/10";
      }

      return {
        text,
        subtext: "Final",
        className: `${bgClass} ${textClass} text-center cursor-pointer transition font-mono font-bold ${isCompact ? 'text-[10px]' : 'text-xs'}`,
        match,
        disabled: false
      };
    }

    // Upcoming match
    let text = "TBD";
    let subtext = match.status;
    let bgClass = "bg-slate-900/20 hover:bg-slate-850/50";
    let textClass = "text-slate-400";

    if (match.status === MatchStatus.LIVE) {
      text = "LIVE";
      textClass = "text-amber-400 font-black animate-pulse";
    } else if (match.status === MatchStatus.READY) {
      text = "VS";
      textClass = "text-blue-400 font-semibold";
    } else if (match.time) {
      text = match.time;
      textClass = "text-slate-300 font-mono";
    } else if (match.status === MatchStatus.SCHEDULED) {
      text = "SCHED";
      textClass = "text-slate-400 font-mono";
    } else if (match.status === MatchStatus.LOCKED) {
      text = "LOCKED";
      textClass = "text-slate-500";
    }

    return {
      text,
      subtext,
      className: `${bgClass} ${textClass} text-center cursor-pointer transition ${isCompact ? 'text-[9px]' : 'text-[10px]'} font-mono font-medium`,
      match,
      disabled: false
    };
  };

  const padClass = isCompact ? "p-1.5" : "p-3";
  const labelWidth = isCompact ? "min-w-[90px] max-w-[100px]" : "min-w-[130px] max-w-[150px]";
  const cellWidth = isCompact ? "min-w-[50px] max-w-[70px]" : "min-w-[75px] max-w-[110px]";

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900 pb-3">
        <div>
          <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-sans">
            {group ? `${group.name} Match Matrix` : "Round Robin Match Matrix"}
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5 font-sans">
            Rows = Home/A, Columns = Away/B. Click any active match cell to view details.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Win</span>
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Loss</span>
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> Ready</span>
        </div>
      </div>

      {/* Main outer scrolling container for the grid */}
      <div className="overflow-auto max-h-[600px] border border-slate-900 rounded-xl scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
        <table className="w-full border-collapse table-fixed">
          <thead>
            <tr className="bg-slate-950">
              {/* Sticky Top-Left Empty Header Cell */}
              <th className={`sticky top-0 left-0 z-30 bg-slate-950 border-b border-r border-slate-900 text-slate-500 text-[10px] font-mono uppercase tracking-wider text-left align-middle ${padClass} ${labelWidth}`}>
                Competitor
              </th>
              {competitors.map(c => (
                <th 
                  key={c.id} 
                  className={`sticky top-0 z-25 bg-slate-950 border-b border-slate-900 text-slate-300 text-[10px] font-bold uppercase tracking-wider text-center align-middle truncate ${padClass} ${cellWidth}`}
                  title={c.name}
                >
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {competitors.map(row => (
              <tr key={row.id} className="border-b border-slate-900/60 hover:bg-slate-900/5">
                {/* Sticky First Column Row Header Cell */}
                <td 
                  className={`sticky left-0 z-20 bg-slate-950 border-r border-slate-900 font-semibold text-xs text-slate-200 truncate align-middle ${padClass} ${labelWidth}`}
                  title={row.name}
                >
                  {row.name}
                </td>
                {/* Column cells */}
                {competitors.map(col => {
                  const cell = getCellContent(row, col);
                  return (
                    <td 
                      key={col.id} 
                      className={`border border-slate-900 text-center transition select-none align-middle ${padClass} ${cellWidth} ${cell.className}`}
                      onClick={() => {
                        if (!cell.disabled && cell.match) {
                          onMatchClick(cell.match);
                        }
                      }}
                      title={cell.match ? `${row.name} vs ${col.id === cell.match.playerAId ? cell.match.playerAName : cell.match.playerBName} (${cell.subtext})` : ""}
                    >
                      <div className={`flex flex-col items-center justify-center ${isCompact ? 'min-h-[22px]' : 'min-h-[32px]'}`}>
                        <span className="leading-tight">{cell.text}</span>
                        {!isCompact && cell.subtext && cell.subtext !== "Completed" && cell.subtext !== "Ready" && (
                          <span className="text-[8px] text-slate-500 mt-0.5 leading-none">{cell.subtext}</span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
