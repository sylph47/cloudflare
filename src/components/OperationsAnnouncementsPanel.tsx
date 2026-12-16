/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { AnnouncementManager, BroadcastAnnouncement } from "../AnnouncementManager";
import { Megaphone, AlertTriangle, Send, ShieldAlert, Layers, Users, Shield, Clock } from "lucide-react";

interface OperationsAnnouncementsPanelProps {
  tournamentId: string;
  tournamentName: string;
  onSystemLog: (text: string) => void;
  onAnnouncementCreated?: () => void;
}

export const OperationsAnnouncementsPanel: React.FC<OperationsAnnouncementsPanelProps> = ({
  tournamentId,
  tournamentName,
  onSystemLog,
  onAnnouncementCreated
}) => {
  const [broadcasts, setBroadcasts] = React.useState<BroadcastAnnouncement[]>([]);
  const [message, setMessage] = React.useState("");
  const [priority, setPriority] = React.useState<'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'>('NORMAL');
  const [scope, setScope] = React.useState<BroadcastAnnouncement['scope']>('all');
  const [targetLabel, setTargetLabel] = React.useState("");

  const refreshBroadcasts = React.useCallback(() => {
    // Make sure mock is seeded first
    AnnouncementManager.seedMockBroadcasts();
    const list = AnnouncementManager.getBroadcasts(tournamentId);
    setBroadcasts(list);
  }, [tournamentId]);

  React.useEffect(() => {
    refreshBroadcasts();
  }, [refreshBroadcasts]);

  const handleBroadcastSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    // Call AnnouncementManager
    const newB = AnnouncementManager.createBroadcast({
      tournamentId,
      tournamentName,
      scope,
      targetLabel: targetLabel.trim() ? targetLabel : undefined,
      message,
      priority,
      senderName: "Operations Center"
    });

    onSystemLog(`Broadcast announcement sent to ${scope}: "${message.substring(0, 30)}..."`);
    setMessage("");
    setTargetLabel("");
    setPriority("NORMAL");
    setScope("all");
    
    refreshBroadcasts();
    if (onAnnouncementCreated) onAnnouncementCreated();
  };

  const getPriorityLabelColor = (p: BroadcastAnnouncement['priority']) => {
    switch (p) {
      case 'CRITICAL': return 'bg-rose-500/10 text-rose-400 border border-rose-900/30';
      case 'HIGH': return 'bg-amber-500/10 text-amber-400 border border-amber-900/30';
      case 'NORMAL': return 'bg-blue-500/10 text-blue-400 border border-blue-900/30';
      case 'LOW': return 'bg-slate-500/10 text-slate-500 border border-slate-800';
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl space-y-4 font-sans text-left" id="operations-announcements-panel">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Create Broadcast Form column */}
        <div className="lg:col-span-5 space-y-4 border-r border-slate-900 pr-0 lg:pr-5">
          <div>
            <h3 className="text-sm font-bold text-slate-100 font-sans tracking-tight flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-400 animate-bounce" />
              Emergency & Live Broadcasts
            </h3>
            <p className="text-[11px] text-slate-500 leading-none mt-1">
              Send instant push alert notifications to players, referees, and spectators.
            </p>
          </div>

          <form onSubmit={handleBroadcastSubmit} className="space-y-3.5 text-left">
            {/* Target Scope */}
            <div className="space-y-1 text-left">
              <label className="text-[9px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Target Scope / Audience
              </label>
              <div className="grid grid-cols-3 gap-1 bg-slate-900 p-0.5 rounded-xl border border-slate-800 text-[10px] font-bold">
                {([
                  { key: 'all', label: 'All' },
                  { key: 'referees', label: 'Referees' },
                  { key: 'players', label: 'Players' }
                ] as const).map(sc => (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => setScope(sc.key)}
                    className={`py-1.5 rounded-lg transition cursor-pointer font-bold ${
                      scope === sc.key
                        ? 'bg-slate-950 text-slate-200 border border-slate-850'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Target Label (like Semifinals or Station 4) */}
            {scope !== 'all' && (
              <div className="space-y-1 text-left">
                <label className="text-[9px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                  Target Label/Location (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Semifinals, court_3"
                  value={targetLabel}
                  onChange={(e) => setTargetLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-500 transition font-mono"
                />
              </div>
            )}

            {/* Priority and Message */}
            <div className="space-y-1 text-left">
              <label className="text-[9px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Alert Priority
              </label>
              <select
                value={priority}
                onChange={(e: any) => setPriority(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-500 transition font-sans"
              >
                <option value="LOW">Low (Log only)</option>
                <option value="NORMAL">Normal (Info banner)</option>
                <option value="HIGH">High (Warning header)</option>
                <option value="CRITICAL">Critical (Modal takeover)</option>
              </select>
            </div>

            <div className="space-y-1 text-left">
              <label className="text-[9px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Message Content
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your broadcast message..."
                required
                rows={3}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-amber-500 transition leading-relaxed font-sans"
              />
            </div>

            <button
              type="submit"
              className="w-full h-9 bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-amber-950/20"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Broadcast Alert</span>
            </button>
          </form>
        </div>

        {/* Live Broadcast Feed column */}
        <div className="lg:col-span-7 space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
              Live Broadcast Feed
            </h4>
            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
              {broadcasts.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-850 rounded-xl text-slate-500">
                  No announcements broadcasted yet.
                </div>
              ) : (
                broadcasts.map((b) => {
                  return (
                    <div
                      key={b.id}
                      className="bg-slate-900/40 border border-slate-850/60 rounded-xl p-3 space-y-2 hover:border-slate-850 transition text-left"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[8px] font-mono font-bold px-1.5 py-0.2 rounded ${getPriorityLabelColor(b.priority)}`}>
                            {b.priority}
                          </span>
                          <span className="text-[9px] font-mono text-slate-500 bg-slate-950 px-1 py-0.2 border border-slate-850 rounded uppercase font-bold">
                            Scope: {b.scope} {b.targetLabel ? `(${b.targetLabel})` : ''}
                          </span>
                        </div>
                        <span className="text-[9px] font-mono text-slate-500 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 text-slate-500" />
                          {new Date(b.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {b.message}
                      </p>
                      <div className="text-[9px] text-slate-500 font-mono text-right font-semibold">
                        Sent by {b.senderName}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
