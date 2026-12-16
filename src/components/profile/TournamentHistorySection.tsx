import React from "react";
import { ArrowUpRight, Calendar, Crown, Medal, Trophy } from "lucide-react";
import {
  TournamentHistoryItem,
  TournamentOutcome,
} from "../../types/playerProfile";
import { GameLogoIcon } from "./GameLogoIcon";

interface TournamentHistorySectionProps {
  history: TournamentHistoryItem[];
  isLoading?: boolean;
  onSelectTournament?: (tournamentSlugOrId: string) => void;
}

type HistoryFilter = "ALL" | "COMPLETED" | "LIVE" | "TITLES";
type HistorySort = "NEWEST" | "OLDEST";

function formatBracketType(format: string): string {
  switch (String(format || "").toUpperCase()) {
    case "SINGLE_ELIMINATION":
      return "Single Elimination";
    case "DOUBLE_ELIMINATION":
      return "Double Elimination";
    case "ROUND_ROBIN":
      return "Round Robin";
    case "SWISS":
      return "Swiss";
    case "GROUP_STAGE_PLAYOFFS":
      return "Groups & Playoffs";
    case "MULTI_STAGE":
      return "Multi-Stage";
    default:
      return format.replace(/_/g, " ");
  }
}

function getOutcomeDisplay(
  outcome: TournamentOutcome,
  placement: number | null
): { label: string; colorClass: string; icon: React.ReactNode } {
  if (outcome === "CHAMPION" || placement === 1) {
    return {
      label: "Champion · #1",
      colorClass: "text-amber-300",
      icon: <Crown className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />,
    };
  }
  if (outcome === "RUNNER_UP" || placement === 2) {
    return {
      label: "Runner-up · #2",
      colorClass: "text-slate-200",
      icon: <Medal className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />,
    };
  }
  if (outcome === "IN_PROGRESS") {
    return {
      label: "In Progress",
      colorClass: "text-emerald-400",
      icon: <Trophy className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />,
    };
  }
  if (outcome === "COMPLETED") {
    return {
      label: placement ? `Finished · #${placement}` : "Completed",
      colorClass: "text-sky-300",
      icon: <Trophy className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />,
    };
  }
  return {
    label: "Participated",
    colorClass: "text-slate-300",
    icon: <Trophy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />,
  };
}

function formatDateShort(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export const TournamentHistorySection: React.FC<
  TournamentHistorySectionProps
> = ({ history, isLoading = false, onSelectTournament }) => {
  const [filter, setFilter] = React.useState<HistoryFilter>("ALL");
  const [sortOrder, setSortOrder] = React.useState<HistorySort>("NEWEST");

  const filteredAndSorted = React.useMemo(() => {
    const filtered = history.filter((item) => {
      if (filter === "LIVE") {
        return (
          item.tournamentStatus === "LIVE" ||
          item.result?.outcome === "IN_PROGRESS"
        );
      }
      if (filter === "COMPLETED") {
        return (
          item.tournamentStatus === "COMPLETED" ||
          item.tournamentStatus === "ARCHIVED"
        );
      }
      if (filter === "TITLES") {
        return (
          item.result?.isChampion ||
          item.result?.outcome === "CHAMPION" ||
          item.result?.placement === 1
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aTime = new Date(a.completedAt || a.participatedAt || 0).getTime();
      const bTime = new Date(b.completedAt || b.participatedAt || 0).getTime();
      return sortOrder === "NEWEST" ? bTime - aTime : aTime - bTime;
    });
  }, [history, filter, sortOrder]);

  return (
    <section
      className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 space-y-4 text-left"
      aria-labelledby="section-tournament-history"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <h2
            id="section-tournament-history"
            className="text-sm font-bold text-white tracking-tight"
          >
            Tournament History
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Verified brackets and series played as an individual or roster member.
          </p>
        </div>

        {!isLoading && history.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1">
              {(
                [
                  ["ALL", "All"],
                  ["COMPLETED", "Completed"],
                  ["LIVE", "Live"],
                  ["TITLES", "Titles"],
                ] as Array<[HistoryFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    filter === key
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === "NEWEST" ? "OLDEST" : "NEWEST"))
              }
              className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 py-1 text-xs font-semibold text-slate-300 hover:border-slate-700 hover:text-white transition cursor-pointer"
            >
              {sortOrder === "NEWEST" ? "Newest first" : "Oldest first"}
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-20 rounded-xl border border-slate-800 bg-slate-950/60 animate-pulse"
            />
          ))}
        </div>
      ) : history.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-4 py-8 text-center text-xs text-slate-400">
          No tournament participation records yet.
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-4 py-6 text-center text-xs text-slate-400">
          No tournaments match the selected filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredAndSorted.map((item) => {
            const thumb = item.logoImage || item.bannerImage;
            const outcomeInfo = getOutcomeDisplay(
              item.result.outcome,
              item.result.placement
            );
            const dateLabel = formatDateShort(
              item.completedAt || item.participatedAt
            );
            const navTarget = item.slug || item.tournamentId;

            return (
              <div
                key={`${item.tournamentId}-${item.registrationId || item.participationType}`}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/65 p-4 hover:border-slate-700 transition"
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  {/* Tournament thumbnail + game emblem (icon only, no game name text) */}
                  <div className="relative shrink-0">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        className="h-12 w-12 rounded-xl object-cover border border-slate-800 bg-slate-900"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-xl border border-slate-800 bg-slate-900 flex items-center justify-center">
                        <GameLogoIcon
                          gameId={item.gameId}
                          icon={item.gameIcon}
                          size="md"
                          className="border-0 bg-transparent"
                        />
                      </div>
                    )}
                    {thumb && (
                      <div className="absolute -bottom-1.5 -right-1.5">
                        <GameLogoIcon
                          gameId={item.gameId}
                          icon={item.gameIcon}
                          size="sm"
                          className="h-6 w-6 rounded-md bg-slate-950 border-slate-700"
                        />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {onSelectTournament && navTarget ? (
                        <button
                          type="button"
                          onClick={() => onSelectTournament(navTarget)}
                          className="inline-flex items-center gap-1 text-sm font-bold text-white hover:text-orange-400 transition cursor-pointer text-left"
                        >
                          <span className="truncate">{item.name}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-orange-400" />
                        </button>
                      ) : (
                        <span className="text-sm font-bold text-white truncate">
                          {item.name}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <span>{formatBracketType(item.format)}</span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        {item.participationType === "TEAM" && item.team
                          ? `Team · ${item.team.name}${item.team.tag ? ` [${item.team.tag}]` : ""}`
                          : "Solo"}
                      </span>
                      {dateLabel && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Calendar className="h-3 w-3" aria-hidden="true" />
                            {dateLabel}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Outcome + Match record */}
                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0 border-t sm:border-t-0 border-slate-800/70 pt-2.5 sm:pt-0">
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${outcomeInfo.colorClass}`}
                  >
                    {outcomeInfo.icon}
                    <span>{outcomeInfo.label}</span>
                  </div>

                  <div className="text-xs font-mono text-slate-400 tabular-nums">
                    {item.result.matchesPlayed > 0 ? (
                      <>
                        {item.result.matchesPlayed}{" "}
                        {item.result.matchesPlayed === 1 ? "match" : "matches"} ·{" "}
                        <span className="text-slate-200">
                          {item.result.wins}W-{item.result.losses}L
                          {item.result.draws > 0 ? `-${item.result.draws}D` : ""}
                        </span>
                      </>
                    ) : (
                      <span>{item.tournamentStatus}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
