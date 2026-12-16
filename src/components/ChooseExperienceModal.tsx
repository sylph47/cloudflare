/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { User, Gamepad2, Sliders, X, Shield, Users, Info } from "lucide-react";

interface ChooseExperienceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (experience: 'player' | 'organizer' | 'visitor' | 'official') => void;
}

export const ChooseExperienceModal: React.FC<ChooseExperienceModalProps> = ({
  isOpen,
  onClose,
  onSelect
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn font-sans" id="choose-experience-modal">
      <div 
        className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Glow decorative background element */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-xl bg-slate-800/50 hover:bg-slate-800 transition cursor-pointer"
          title="Close Dialog"
          id="btn-close-chooser"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header */}
        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center justify-center p-2 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 mb-2">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-100 tracking-tight">Explore BracTrac</h2>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Choose a mock profile to experience the tournament platform.
          </p>
        </div>

        {/* Experience Choices */}
        <div className="space-y-3.5">
          {/* VISITOR OPTION */}
          <button
            onClick={() => onSelect('visitor')}
            className="w-full text-left p-4 rounded-2xl bg-slate-950/40 hover:bg-slate-950/80 border border-slate-800 hover:border-slate-700 transition flex gap-4 cursor-pointer group"
            id="btn-select-visitor"
          >
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 group-hover:text-blue-400 transition shrink-0 h-11 w-11 flex items-center justify-center">
              <User className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-slate-200 group-hover:text-white transition">Visitor Profile</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-bold uppercase tracking-wider">Spectator</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Browse tournaments, use the built-in Planner, and view brackets/standings without signing up.
              </p>
            </div>
          </button>

          {/* PLAYER OPTION */}
          <button
            onClick={() => onSelect('player')}
            className="w-full text-left p-4 rounded-2xl bg-slate-950/40 hover:bg-slate-950/80 border border-slate-800 hover:border-slate-700 transition flex gap-4 cursor-pointer group"
            id="btn-select-player"
          >
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 group-hover:text-emerald-400 transition shrink-0 h-11 w-11 flex items-center justify-center">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-slate-200 group-hover:text-white transition">Alex Johnson (Competitor)</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold uppercase tracking-wider">Active</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Step into a loaded competitor account. Highlights "My Match" cards, has team affiliations, stats, and achievements.
              </p>
            </div>
          </button>

          {/* ORGANIZER OPTION */}
          <button
            onClick={() => onSelect('organizer')}
            className="w-full text-left p-4 rounded-2xl bg-slate-950/40 hover:bg-slate-950/80 border border-slate-800 hover:border-slate-700 transition flex gap-4 cursor-pointer group"
            id="btn-select-organizer"
          >
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 group-hover:text-purple-400 transition shrink-0 h-11 w-11 flex items-center justify-center">
              <Sliders className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-slate-200 group-hover:text-white transition">Marcus Aurelius (Director)</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20 font-bold uppercase tracking-wider">Full Admin</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Command the Organizer Dashboard. Manage leagues, view full analytics, schedule fixtures, and advance automated brackets.
              </p>
            </div>
          </button>

          {/* MATCH OFFICIAL OPTION */}
          <button
            onClick={() => onSelect('official')}
            className="w-full text-left p-4 rounded-2xl bg-slate-950/40 hover:bg-slate-950/80 border border-slate-800 hover:border-slate-700 transition flex gap-4 cursor-pointer group"
            id="btn-select-official"
          >
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 group-hover:text-amber-400 transition shrink-0 h-11 w-11 flex items-center justify-center">
              <Shield className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-slate-200 group-hover:text-white transition">Zeus (Chief Match Referee)</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold uppercase tracking-wider">Official</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Operate the Match Official Workspace. Access assigned fixtures, run digital game timers, log player conduct, and attach scorecard evidence.
              </p>
            </div>
          </button>
        </div>

        {/* Footer/Note */}
        <div className="mt-5 pt-4 border-t border-slate-800/50 flex gap-2 text-[11px] text-slate-400">
          <Info className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
          <p>
            No registration or real data involved. You can enable <strong>Playground Mode</strong> inside the showcase to create and save tournaments in browser memory.
          </p>
        </div>
      </div>
    </div>
  );
};
