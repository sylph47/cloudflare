/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Search, ShieldCheck, UserCheck, AlertCircle, PhoneOff } from "lucide-react";
import { IdentityService } from "./IdentityService";
import { PlayerIdentity } from "./identityTypes";

interface PlayerSearchProps {
  onSelectPlayer?: (identity: PlayerIdentity) => void;
  actionLabel?: string;
  excludePlayerBcids?: string[];
}

export const PlayerSearch: React.FC<PlayerSearchProps> = ({
  onSelectPlayer,
  actionLabel = "Select",
  excludePlayerBcids = []
}) => {
  const [queryText, setQueryText] = React.useState("");
  const [results, setResults] = React.useState<PlayerIdentity[]>([]);
  const [hasSearched, setHasSearched] = React.useState(false);

  // Run search when query updates
  React.useEffect(() => {
    const cleanQuery = queryText.trim();
    if (!cleanQuery) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    const timer = setTimeout(() => {
      const searchMatches = IdentityService.searchIdentities(cleanQuery);
      // Filter out excluded players (e.g. already in the team/invited)
      const filtered = searchMatches.filter(p => !excludePlayerBcids.includes(p.bcid));
      setResults(filtered);
      setHasSearched(true);
    }, 150);

    return () => clearTimeout(timer);
  }, [queryText, excludePlayerBcids]);

  return (
    <div className="space-y-4" id="player-search-component">
      {/* Search Bar Input */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
          <Search className="h-4 w-4" />
        </div>
        <input
          type="text"
          placeholder="Search by BCID (e.g. BCP-000254), Name, or Mobile Number..."
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          className="w-full text-xs rounded-xl border border-slate-800 bg-slate-900 pl-10 pr-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition"
          id="player-search-input"
        />
      </div>

      {/* Lookup Note */}
      {queryText.match(/^\d+$/) && (
        <span className="text-[10px] font-mono font-bold text-blue-400 block px-1">
          🔒 Secure Mobile Lookup Active: Match found by phone will NOT expose the phone number in UI results.
        </span>
      )}

      {/* Search Results list */}
      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1" id="player-search-results">
        {results.length > 0 ? (
          results.map((player) => (
            <div 
              key={player.bcid}
              className="flex justify-between items-center bg-slate-950 border border-slate-900 rounded-xl p-3.5 hover:border-slate-800 hover:bg-slate-900/40 transition gap-4"
              id={`search-result-item-${player.bcid}`}
            >
              {/* Profile Details Container */}
              <div className="flex gap-3 items-center min-w-0">
                <img
                  src={player.avatarUrl || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(player.displayName)}`}
                  alt={player.displayName}
                  className="w-10 h-10 rounded-lg object-cover bg-slate-900 border border-slate-800 shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-slate-200 truncate">{player.displayName}</span>
                    {player.isVerified && (
                      <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-blue-600/10 border border-blue-900/30 text-[8px] font-mono font-bold text-blue-400 uppercase tracking-wide">
                        ✓ Verified
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                    <span>{player.bcid}</span>
                    <span>•</span>
                    <span className="flex items-center gap-0.5 text-emerald-400">
                      <ShieldCheck className="h-3 w-3" /> Player Identity Linked
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Trigger */}
              {onSelectPlayer && (
                <button
                  type="button"
                  onClick={() => onSelectPlayer(player)}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-black rounded-lg transition shrink-0 cursor-pointer"
                  id={`btn-select-player-${player.bcid}`}
                >
                  {actionLabel}
                </button>
              )}
            </div>
          ))
        ) : (
          hasSearched && (
            <div className="p-8 text-center bg-slate-950/60 rounded-xl border border-slate-900 space-y-1.5">
              <AlertCircle className="h-5 w-5 text-slate-500 mx-auto" />
              <div className="text-xs text-slate-400 font-medium">No verified players match your query</div>
              <p className="text-[10px] text-slate-500">Try searching for seeded players such as <strong>Kaustubh</strong>, <strong>TenZ</strong>, or BCID <strong>BCP-000254</strong>.</p>
            </div>
          )
        )}
      </div>
    </div>
  );
};
