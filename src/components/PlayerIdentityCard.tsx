/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { PlayerIdentity } from "./identityTypes";
import { ShieldCheck, User, Phone, Fingerprint } from "lucide-react";

interface PlayerIdentityCardProps {
  identity: PlayerIdentity;
  showMobile?: boolean;
  className?: string;
}

export const PlayerIdentityCard: React.FC<PlayerIdentityCardProps> = ({
  identity,
  showMobile = false,
  className = ""
}) => {
  return (
    <div 
      className={`relative overflow-hidden bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl transition hover:border-slate-700 ${className}`}
      id={`player-identity-card-${identity.bcid}`}
    >
      {/* Abstract Background Design Element */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-blue-600/5 rounded-full blur-2xl pointer-events-none"></div>
      <div className="absolute bottom-0 left-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl pointer-events-none"></div>

      <div className="flex gap-4 items-start relative z-10">
        {/* Avatar */}
        <div className="relative shrink-0">
          <img 
            src={identity.avatarUrl || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(identity.displayName)}`} 
            alt={identity.displayName}
            className="w-14 h-14 rounded-xl object-cover bg-slate-900 border border-slate-800"
            referrerPolicy="no-referrer"
          />
          {identity.isVerified && (
            <span className="absolute -bottom-1 -right-1 bg-blue-700 border border-slate-950 rounded-full p-0.5 text-white flex items-center justify-center">
              <ShieldCheck className="h-3 w-3 fill-white stroke-blue-700" />
            </span>
          )}
        </div>

        {/* Details */}
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4 className="text-sm font-black text-slate-100 truncate tracking-tight font-sans">
              {identity.displayName}
            </h4>
            {identity.isVerified && (
              <span 
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-blue-600/10 border border-blue-900/40 text-[9px] font-black text-blue-400 font-mono tracking-wide uppercase"
                id={`verified-badge-${identity.bcid}`}
              >
                ✓ Verified Player
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1 text-[11px] font-mono font-medium">
            <div className="flex items-center gap-1.5 text-slate-400">
              <Fingerprint className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <span>BCID: <strong className="text-slate-300 font-bold">{identity.bcid}</strong></span>
            </div>

            {showMobile && (
              <div className="flex items-center gap-1.5 text-slate-400" id="card-private-mobile-view">
                <Phone className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                <span>Mobile: <strong className="text-slate-300">+{identity.mobileNumber}</strong></span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Futuristic footer strip */}
      <div className="mt-4 pt-3 border-t border-slate-900 flex justify-between items-center text-[8px] font-mono text-slate-500 tracking-wider uppercase">
        <span>Identity Protocol P1</span>
        <span>BC ID: {identity.bcid}</span>
      </div>
    </div>
  );
};
