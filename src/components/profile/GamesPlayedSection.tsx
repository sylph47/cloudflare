import React from "react";
import { DerivedGamePlayed } from "../../types/playerProfile";
import { GameLogoIcon } from "./GameLogoIcon";

interface GamesPlayedSectionProps {
  gamesPlayed: DerivedGamePlayed[];
  isLoading?: boolean;
}

/**
 * Strictly renders derived games from actual tournament participation.
 * Displays crisp game icons/logos + tournament counts ONLY — NO game names as text.
 */
export const GamesPlayedSection: React.FC<GamesPlayedSectionProps> = ({
  gamesPlayed,
  isLoading = false,
}) => {
  return (
    <section
      className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 space-y-4 text-left"
      aria-labelledby="section-games-played"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <h2
            id="section-games-played"
            className="text-sm font-bold text-white tracking-tight"
          >
            Games Played
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automatically recorded from official tournament participation.
          </p>
        </div>
        {!isLoading && gamesPlayed.length > 0 && (
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {gamesPlayed.length} {gamesPlayed.length === 1 ? "title" : "titles"}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="flex flex-wrap gap-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-16 w-16 rounded-2xl border border-slate-800 bg-slate-950/60 animate-pulse"
            />
          ))}
        </div>
      ) : gamesPlayed.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-4 py-6 text-center text-xs text-slate-400">
          No games recorded yet. Games appear automatically after competing in a live or completed tournament.
        </div>
      ) : (
        <div
          className="flex flex-wrap gap-3"
          data-testid="games-played-logo-grid"
        >
          {gamesPlayed.map((game) => (
            <div
              key={game.gameId}
              className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/70 px-3.5 py-3 min-w-[76px]"
              data-game-played-id={game.gameId}
            >
              <GameLogoIcon
                gameId={game.gameId}
                icon={game.icon}
                size="lg"
              />
              <span className="text-[11px] font-mono font-semibold text-slate-400 tabular-nums">
                {game.tournamentsCount}×
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
