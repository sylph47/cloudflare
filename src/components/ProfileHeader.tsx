/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { User, Shield, MapPin, Calendar, Crown, Users } from "lucide-react";
import { UserProfile, Team } from "../types";

interface ProfileHeaderProps {
  type: "player" | "team";
  playerData?: UserProfile;
  teamData?: Team;
  captainName?: string;
  memberCount?: number;
}

const COUNTRY_MAP: Record<string, { name: string; flag: string }> = {
  USA: { name: "United States", flag: "🇺🇸" },
  CAN: { name: "Canada", flag: "🇨🇦" },
  UK: { name: "United Kingdom", flag: "🇬🇧" },
  GBR: { name: "United Kingdom", flag: "🇬🇧" },
  AUS: { name: "Australia", flag: "🇦🇺" },
  NZL: { name: "New Zealand", flag: "🇳🇿" },
  IND: { name: "India", flag: "🇮🇳" },
  GER: { name: "Germany", flag: "🇩🇪" },
  FRA: { name: "France", flag: "🇫🇷" },
  JPN: { name: "Japan", flag: "🇯🇵" },
  SGP: { name: "Singapore", flag: "🇸🇬" },
};

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  type,
  playerData,
  teamData,
  captainName,
  memberCount
}) => {
  if (type === "player" && playerData) {
    const countryInfo = playerData.country ? COUNTRY_MAP[playerData.country.toUpperCase()] : null;
    const countryLabel = countryInfo ? `${countryInfo.flag} ${countryInfo.name}` : playerData.country;
    const avatar = playerData.avatarUrl || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(playerData.name)}`;
    const formattedDate = playerData.joinedDate 
      ? new Date(playerData.joinedDate).toLocaleDateString("en-US", { year: "numeric", month: "long" }) 
      : "January 2026";

    return (
      <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6 md:p-8 flex flex-col sm:flex-row items-center gap-6 relative overflow-hidden" id="player-profile-header">
        {/* Glow Effects */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none"></div>
        
        <div className="relative group shrink-0">
          <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl blur opacity-30 group-hover:opacity-50 transition duration-300"></div>
          <img
            src={avatar}
            alt={playerData.name}
            className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl border border-slate-800 bg-slate-900 object-cover relative z-10"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="flex-1 text-center sm:text-left space-y-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex flex-col sm:flex-row sm:items-center gap-2">
              <span>{playerData.name}</span>
              {playerData.username && (
                <span className="text-sm font-medium text-slate-400 font-mono sm:mt-1">
                  @{playerData.username}
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 font-mono">
              COMPETITOR ID: <span className="text-blue-400 font-bold">{playerData.id}</span>
            </p>
          </div>

          {playerData.bio && (
            <p className="text-sm text-slate-300 max-w-xl leading-relaxed font-medium">
              {playerData.bio}
            </p>
          )}

          <div className="flex flex-wrap justify-center sm:justify-start items-center gap-4 text-xs font-semibold text-slate-400 font-mono">
            {countryLabel && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
                <MapPin className="h-3.5 w-3.5 text-blue-400" />
                <span>{countryLabel}</span>
              </span>
            )}
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
              <Calendar className="h-3.5 w-3.5 text-indigo-400" />
              <span>Joined {formattedDate}</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (type === "team" && teamData) {
    const logo = teamData.logo || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(teamData.teamName)}`;
    const formattedDate = teamData.createdAt 
      ? new Date(teamData.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long" }) 
      : "January 2026";

    return (
      <div className="bg-slate-950/60 border border-slate-800 rounded-3xl p-6 md:p-8 flex flex-col sm:flex-row items-center gap-6 relative overflow-hidden" id="team-profile-header">
        {/* Glow Effects */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none"></div>

        <div className="relative group shrink-0">
          <div className="absolute -inset-0.5 bg-gradient-to-r from-emerald-500 to-teal-600 rounded-2xl blur opacity-30 group-hover:opacity-50 transition duration-300"></div>
          <img
            src={logo}
            alt={teamData.teamName}
            className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl border border-slate-800 bg-slate-900 object-cover relative z-10 p-2"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="flex-1 text-center sm:text-left space-y-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex flex-col sm:flex-row sm:items-center gap-2">
              <span>{teamData.teamName}</span>
              {teamData.tag && (
                <span className="text-sm font-extrabold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded font-mono sm:mt-1 w-fit mx-auto sm:mx-0">
                  [{teamData.tag.toUpperCase()}]
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 font-mono">
              TEAM ID: <span className="text-emerald-400 font-bold">{teamData.id}</span>
            </p>
          </div>

          <div className="flex flex-wrap justify-center sm:justify-start items-center gap-4 text-xs font-semibold text-slate-400 font-mono">
            {captainName && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
                <Crown className="h-3.5 w-3.5 text-amber-400" />
                <span>Captain: <span className="text-white">{captainName}</span></span>
              </span>
            )}
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              <span>{memberCount || 0} Members</span>
            </span>
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
              <Calendar className="h-3.5 w-3.5 text-teal-400" />
              <span>Est. {formattedDate}</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
