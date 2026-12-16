import React from "react";
import { ChevronRight, Shield, User, Users } from "lucide-react";
import {
  PlayerTeamEntry,
  PlayerTeamsAllocation,
} from "../../types/playerProfile";

interface PlayerTeamsSectionProps {
  teams: PlayerTeamsAllocation;
  isLoading?: boolean;
  onViewTeam?: (teamId: string, teamName?: string) => void;
  onViewPlayer?: (usernameOrId: string, displayName?: string) => void;
}

const TeamAvatar: React.FC<{ team: PlayerTeamEntry }> = ({ team }) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  if (team.logo && !imgFailed) {
    return (
      <img
        src={team.logo}
        alt={`${team.name} logo`}
        onError={() => setImgFailed(true)}
        className="h-11 w-11 rounded-xl object-cover border border-slate-700 bg-slate-950 shrink-0"
      />
    );
  }

  return (
    <div className="h-11 w-11 rounded-xl border border-slate-700 bg-slate-950 flex items-center justify-center text-xs font-extrabold font-mono text-orange-400 shrink-0">
      {(team.tag || team.name.slice(0, 3)).toUpperCase().slice(0, 4)}
    </div>
  );
};

export const PlayerTeamsSection: React.FC<PlayerTeamsSectionProps> = ({
  teams,
  isLoading = false,
  onViewTeam,
  onViewPlayer,
}) => {
  const activeTeams = teams.activeTeams || [];
  const isIndependent =
    teams.isIndependentCompetitor || activeTeams.length === 0;

  return (
    <section
      className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 space-y-4 text-left"
      aria-labelledby="section-player-teams"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div>
          <h2
            id="section-player-teams"
            className="text-sm font-bold text-white tracking-tight"
          >
            Teams & Roster
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Active team allocations and current competitor standing.
          </p>
        </div>
        {!isLoading && (
          <span
            className={`text-xs font-semibold ${
              isIndependent ? "text-slate-300" : "text-emerald-400"
            }`}
          >
            {isIndependent
              ? "Independent Competitor"
              : `${activeTeams.length} Active ${activeTeams.length === 1 ? "Team" : "Teams"}`}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="h-24 rounded-xl border border-slate-800 bg-slate-950/60 animate-pulse" />
      ) : isIndependent ? (
        <div
          className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4"
          data-testid="independent-competitor-state"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300">
            <User className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">
              Independent Competitor
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Currently competing solo without an active team roster allocation.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {activeTeams.map((team, idx) => {
            const isPrimary =
              teams.primaryTeam?.teamId === team.teamId || idx === 0;
            const acceptedRoster = Array.isArray(team.roster) ? team.roster : [];

            return (
              <div
                key={team.teamId}
                className="rounded-xl border border-slate-800 bg-slate-950/65 p-4 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamAvatar team={team} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">
                          {team.name}
                        </span>
                        {team.tag && (
                          <span className="text-xs font-mono font-semibold text-orange-400">
                            [{team.tag}]
                          </span>
                        )}
                        {isPrimary && (
                          <span className="text-[11px] font-semibold text-emerald-400">
                            · Primary
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Shield className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          {team.role}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          {team.memberCount}{" "}
                          {team.memberCount === 1 ? "member" : "members"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {onViewTeam && (
                    <button
                      type="button"
                      onClick={() => onViewTeam(team.teamId, team.name)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 hover:border-slate-600 hover:text-white px-3 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
                    >
                      <span>View Team</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {acceptedRoster.length > 0 && (
                  <div className="border-t border-slate-800/80 pt-3">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">
                      Active Roster
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {acceptedRoster.map((member) => {
                        const targetId = member.username || member.playerId;
                        const canClick = Boolean(onViewPlayer && targetId);
                        return (
                          <button
                            key={member.playerId}
                            type="button"
                            disabled={!canClick}
                            onClick={() => {
                              if (canClick) {
                                onViewPlayer?.(targetId, member.displayName);
                              }
                            }}
                            className={`flex items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-2 text-left transition ${
                              canClick
                                ? "hover:border-slate-700 cursor-pointer"
                                : "cursor-default"
                            }`}
                          >
                            {member.avatar ? (
                              <img
                                src={member.avatar}
                                alt=""
                                className="h-6 w-6 rounded-md object-cover bg-slate-950 shrink-0"
                              />
                            ) : (
                              <div className="h-6 w-6 rounded-md bg-slate-950 border border-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-300 shrink-0">
                                {(member.displayName || "P")[0]?.toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-slate-200 truncate">
                                {member.displayName}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 truncate">
                                {member.username ? `@${member.username} · ` : ""}
                                {member.role}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
