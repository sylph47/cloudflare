/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Send, ShieldCheck, Mail, Users } from "lucide-react";
import { PlayerSearch } from "./PlayerSearch";
import { PlayerIdentity } from "./identityTypes";
import { IdentityService } from "./IdentityService";
import { eventDispatcher } from "../notificationEvents";

interface InvitePlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamId: string;
  teamName: string;
  captainId: string;
  captainName: string;
  onInvitationSent?: () => void;
  onSystemLog?: (text: string) => void;
}

export const InvitePlayerModal: React.FC<InvitePlayerModalProps> = ({
  isOpen,
  onClose,
  teamId,
  teamName,
  captainId,
  captainName,
  onInvitationSent,
  onSystemLog
}) => {
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSelectPlayer = (player: PlayerIdentity) => {
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      // Create invitation
      const invite = IdentityService.createInvitation(
        teamId,
        teamName,
        captainId,
        captainName,
        player.bcid
      );

      // Trigger Notification Event
      eventDispatcher.emit({
        type: 'SYSTEM_ALERT',
        timestamp: new Date().toISOString(),
        recipientId: player.id, // Direct to user
        recipientType: 'Player',
        title: `📨 Team Invitation from ${captainName}`,
        message: `You have been invited to join team "${teamName}". Head to team settings to accept or decline.`,
        priority: 'HIGH'
      });

      if (onSystemLog) {
        onSystemLog(`Invitation Dispatch: Sent roster invitation for team "${teamName}" to player ${player.displayName} (${player.bcid}).`);
      }

      setSuccessMsg(`Roster invitation sent to ${player.displayName} (${player.bcid}) successfully!`);

      if (onInvitationSent) {
        onInvitationSent();
      }

      // Auto-close after a delay
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 1800);
    } catch (e: any) {
      setErrorMsg(e.message || "Failed to send roster invitation.");
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[180] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-fadeIn">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-2xl relative space-y-4 text-left"
          id="invite-player-modal-content"
        >
          {/* Close Header */}
          <div className="flex justify-between items-center border-b border-slate-900 pb-3">
            <h3 className="text-sm font-black text-slate-100 flex items-center gap-1.5 font-sans">
              <Users className="h-4.5 w-4.5 text-blue-500" />
              Invite Team Roster Member
            </h3>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-200 transition"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Context Banner */}
          <div className="p-3 bg-slate-900 rounded-xl border border-slate-850 text-[11px] text-slate-400 leading-relaxed font-medium">
            Inviting players to <strong className="text-slate-200">{teamName}</strong>. Captain <strong className="text-slate-200">{captainName}</strong> can invite players by searching their platform credentials.
          </div>

          {/* Success Banner */}
          {successMsg && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl text-xs flex gap-2" id="invite-success-banner">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 animate-pulse" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex gap-2" id="invite-error-banner">
              <X className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Search Area */}
          <div className="space-y-2">
            <label className="text-[10px] uppercase font-mono text-slate-500 font-bold tracking-wider">
              Search Verified Player Directory
            </label>
            <PlayerSearch 
              onSelectPlayer={handleSelectPlayer}
              actionLabel="Send Invite"
            />
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
