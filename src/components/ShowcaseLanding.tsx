/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion } from "motion/react";
import { 
  User, 
  Gamepad2, 
  Sliders, 
  Check, 
  Sparkles, 
  Star, 
  Zap, 
  ShieldAlert, 
  Shield,
  ArrowRight,
  Info
} from "lucide-react";

interface ShowcaseLandingProps {
  onSelectExperience: (experience: 'player' | 'organizer' | 'visitor' | 'official') => void;
}

export const ShowcaseLanding: React.FC<ShowcaseLandingProps> = ({ onSelectExperience }) => {
  return (
    <div className="py-12 md:py-24 max-w-6xl mx-auto px-4 font-sans text-left relative" id="showcase-landing-page">
      {/* Glow decorative background elements */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-indigo-500/5 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute top-10 left-1/4 w-[300px] h-[300px] bg-blue-500/5 rounded-full blur-[100px] pointer-events-none"></div>

      {/* Hero Header Section */}
      <div className="text-center space-y-6 mb-16 md:mb-24 max-w-3xl mx-auto relative z-10">
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/80 text-amber-400 border border-amber-500/20 text-xs font-semibold tracking-wider uppercase mb-1 shadow-inner shadow-amber-950/20"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
          <span>Interactive Demo Lab</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-tight"
        >
          Experience BracTrac
        </motion.h1>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="text-base sm:text-lg md:text-xl text-slate-300 leading-relaxed max-w-2xl mx-auto font-medium"
        >
          Run tournaments exactly the way organizers, players and spectators experience them. No signup required.
        </motion.p>
      </div>

      {/* Grid of Four Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8 items-stretch mb-16 md:mb-20 relative z-10">
        
        {/* CARD 1: ORGANIZER (Recommended first) */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="flex flex-col bg-slate-950/45 backdrop-blur-md border border-amber-500/25 rounded-3xl p-6 md:p-8 hover:border-amber-500/50 hover:bg-slate-900/60 transition-all duration-300 shadow-2xl shadow-amber-950/5 relative group overflow-hidden"
          id="showcase-card-organizer"
        >
          {/* Subtle Top Indicator Line */}
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-amber-500 to-orange-500"></div>
          
          {/* Recommended Badge Overlay */}
          <div className="absolute -top-3 right-6 px-3 py-1 rounded-full bg-amber-500 text-slate-950 border border-amber-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-lg shadow-amber-950/50">
            <Star className="h-3 w-3 fill-slate-950 shrink-0" />
            <span>Recommended</span>
          </div>
          
          <div className="space-y-6 flex-1 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Card Header & Description */}
              <div className="space-y-3.5 border-b border-slate-800/80 pb-5">
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 w-fit">
                  <Sliders className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-xl text-white tracking-tight flex items-center gap-2">
                    Organizer
                  </h3>
                  <p className="text-[11px] text-amber-400 font-bold tracking-wide mt-1 uppercase font-mono">
                    Best way to experience every major BracTrac feature.
                  </p>
                </div>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-medium">
                  Create and manage tournaments from start to finish.
                </p>
              </div>

              {/* Feature List (Exactly 5) */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Key Capabilities</h4>
                <ul className="space-y-3 text-xs sm:text-sm text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Tournament creation</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Bracket generation</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Universal Match Result System</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Analytics Dashboard</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Multi-Stage Tournaments</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* CTA Button */}
            <div className="pt-6 border-t border-slate-800/40">
              <button
                onClick={() => onSelectExperience('organizer')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm tracking-wide transition-all duration-200 shadow-lg shadow-amber-900/15 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-500"
                id="btn-explore-organizer"
              >
                <span>Enter Organizer Demo</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* CARD 2: PLAYER */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          className="flex flex-col bg-slate-950/45 backdrop-blur-md border border-slate-800/85 rounded-3xl p-6 md:p-8 hover:border-emerald-500/35 hover:bg-slate-900/60 transition-all duration-300 shadow-xl relative group overflow-hidden"
          id="showcase-card-player"
        >
          {/* Subtle Top Indicator Line */}
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-emerald-500/40 to-teal-500/40 group-hover:from-emerald-500 group-hover:to-teal-500 transition-all duration-300"></div>

          <div className="space-y-6 flex-1 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Card Header & Description */}
              <div className="space-y-3.5 border-b border-slate-800/80 pb-5">
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800/80 text-emerald-400 w-fit group-hover:border-emerald-500/20 group-hover:bg-emerald-950/15 transition-all">
                  <Gamepad2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-xl text-white tracking-tight">
                    Player
                  </h3>
                  <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-500 bg-slate-900 px-2 py-0.5 rounded border border-slate-800/80 inline-block mt-1">
                    Participant Experience
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-medium">
                  Experience BracTrac exactly as a tournament participant.
                </p>
              </div>

              {/* Feature List (Exactly 5) */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Key Capabilities</h4>
                <ul className="space-y-3 text-xs sm:text-sm text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-emerald-500/10 text-emerald-400 shrink-0 mt-0.5 border border-emerald-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Upcoming Matches</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-emerald-500/10 text-emerald-400 shrink-0 mt-0.5 border border-emerald-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Notifications</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-emerald-500/10 text-emerald-400 shrink-0 mt-0.5 border border-emerald-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">My Teams</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-emerald-500/10 text-emerald-400 shrink-0 mt-0.5 border border-emerald-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Live Brackets</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-emerald-500/10 text-emerald-400 shrink-0 mt-0.5 border border-emerald-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Match History</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* CTA Button */}
            <div className="pt-6 border-t border-slate-800/40">
              <button
                onClick={() => onSelectExperience('player')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-4 rounded-2xl bg-slate-900 hover:bg-emerald-700 border border-slate-800 hover:border-emerald-500 text-slate-200 hover:text-white font-bold text-sm tracking-wide transition-all duration-200 shadow-md cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-500"
                id="btn-explore-player"
              >
                <span>Enter Player Demo</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* CARD 3: VISITOR */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.35 }}
          className="flex flex-col bg-slate-950/45 backdrop-blur-md border border-slate-800/85 rounded-3xl p-6 md:p-8 hover:border-blue-500/35 hover:bg-slate-900/60 transition-all duration-300 shadow-xl relative group overflow-hidden"
          id="showcase-card-visitor"
        >
          {/* Subtle Top Indicator Line */}
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-500/40 to-indigo-500/40 group-hover:from-blue-500 group-hover:to-indigo-500 transition-all duration-300"></div>

          <div className="space-y-6 flex-1 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Card Header & Description */}
              <div className="space-y-3.5 border-b border-slate-800/80 pb-5">
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800/80 text-blue-400 w-fit group-hover:border-blue-500/20 group-hover:bg-blue-950/15 transition-all">
                  <User className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-xl text-white tracking-tight">
                    Visitor
                  </h3>
                  <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-500 bg-slate-900 px-2 py-0.5 rounded border border-slate-800/80 inline-block mt-1">
                    Public View
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-medium">
                  Browse tournaments without creating an account.
                </p>
              </div>

              {/* Feature List (Exactly 5) */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Key Capabilities</h4>
                <ul className="space-y-3 text-xs sm:text-sm text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-blue-500/10 text-blue-400 shrink-0 mt-0.5 border border-blue-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Public Tournaments</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-blue-500/10 text-blue-400 shrink-0 mt-0.5 border border-blue-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Live Brackets</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-blue-500/10 text-blue-400 shrink-0 mt-0.5 border border-blue-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Standings</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-blue-500/10 text-blue-400 shrink-0 mt-0.5 border border-blue-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Tournament Planner</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-blue-500/10 text-blue-400 shrink-0 mt-0.5 border border-blue-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Results</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* CTA Button */}
            <div className="pt-6 border-t border-slate-800/40">
              <button
                onClick={() => onSelectExperience('visitor')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-4 rounded-2xl bg-slate-900 hover:bg-blue-700 border border-slate-800 hover:border-blue-500 text-slate-200 hover:text-white font-bold text-sm tracking-wide transition-all duration-200 shadow-md cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500"
                id="btn-explore-visitor"
              >
                <span>Enter Visitor Demo</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* CARD 4: MATCH OFFICIAL */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.45 }}
          className="flex flex-col bg-slate-950/45 backdrop-blur-md border border-slate-800/85 rounded-3xl p-6 md:p-8 hover:border-amber-500/35 hover:bg-slate-900/60 transition-all duration-300 shadow-xl relative group overflow-hidden"
          id="showcase-card-official"
        >
          {/* Subtle Top Indicator Line */}
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-amber-500/40 to-orange-500/40 group-hover:from-amber-500 group-hover:to-orange-500 transition-all duration-300"></div>

          <div className="space-y-6 flex-1 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Card Header & Description */}
              <div className="space-y-3.5 border-b border-slate-800/80 pb-5">
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800/80 text-amber-400 w-fit group-hover:border-amber-500/20 group-hover:bg-amber-950/15 transition-all">
                  <Shield className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-xl text-white tracking-tight">
                    Official
                  </h3>
                  <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-500 bg-slate-900 px-2 py-0.5 rounded border border-slate-800/80 inline-block mt-1">
                    Officiating Room
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-medium">
                  Run active matches, log incidents and upload scorecards.
                </p>
              </div>

              {/* Feature List (Exactly 5) */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Key Capabilities</h4>
                <ul className="space-y-3 text-xs sm:text-sm text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Active Game Timers</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Conduct & Incident Reporting</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Evidence Meta-uploader</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Private Referee Notes</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <div className="p-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0 mt-0.5 border border-amber-500/25">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-medium">Match Command Events</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* CTA Button */}
            <div className="pt-6 border-t border-slate-800/40">
              <button
                onClick={() => onSelectExperience('official')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-4 rounded-2xl bg-slate-900 hover:bg-amber-700 border border-slate-800 hover:border-amber-500 text-slate-200 hover:text-white font-bold text-sm tracking-wide transition-all duration-200 shadow-md cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-500"
                id="btn-explore-official"
              >
                <span>Enter Referee Demo</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </motion.div>

      </div>

      {/* COMPACT BENEFITS BADGES */}
      <motion.div 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.45 }}
        className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 mb-12"
      >
        <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-950/65 border border-slate-800/80 shadow-md">
          <span className="text-sm">🚀</span>
          <span className="text-xs font-bold text-slate-300">No Signup</span>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-950/65 border border-slate-800/80 shadow-md">
          <span className="text-sm">⚡</span>
          <span className="text-xs font-bold text-slate-300">Instant Access</span>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-950/65 border border-slate-800/80 shadow-md">
          <span className="text-sm">🎮</span>
          <span className="text-xs font-bold text-slate-300">Fully Interactive</span>
        </div>
      </motion.div>

      {/* FOOTER NOTE */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.55 }}
        className="flex items-start md:items-center justify-center gap-3 px-6 py-4 bg-slate-950/40 border border-slate-800/50 rounded-2xl max-w-xl mx-auto text-center"
      >
        <Info className="h-5 w-5 text-slate-500 shrink-0 mt-0.5 md:mt-0" />
        <p className="text-xs text-slate-400 font-medium leading-relaxed">
          All showcase data is temporary and automatically resets.
          <span className="block mt-0.5 text-slate-500 font-normal">This environment is designed for product evaluation and learning.</span>
        </p>
      </motion.div>
    </div>
  );
};
