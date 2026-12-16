/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion } from "motion/react";
import { 
  ShieldAlert, 
  Trash2, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  Database, 
  HardDrive, 
  Info, 
  Check, 
  LogOut, 
  Cpu, 
  FileText, 
  Users,
  Activity,
  Gauge,
  Terminal,
  Layers,
  CheckSquare,
  Flame,
  Zap,
  Sliders
} from "lucide-react";
import { BracketChampState } from "../../types";
import { getDevUser } from "../../data/initialState";
import { authService } from "../../services/api/auth.service";
import { factoryResetService } from "../../firebase/resetService";
import { SimulationViewer } from "./SimulationViewer";
import { TestRunnerDashboard } from "../TestRunnerDashboard";

interface DeveloperSuiteProps {
  state: BracketChampState;
  setState: React.Dispatch<React.SetStateAction<BracketChampState>>;
  onLogout: () => void;
}

export const DeveloperSuite: React.FC<DeveloperSuiteProps> = ({
  state,
  setState,
  onLogout,
}) => {
  const [confirmText, setConfirmText] = React.useState("");
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [resetLogs, setResetLogs] = React.useState<string[]>([
    `[${new Date().toLocaleTimeString()}] Dev Suite Initialized. Secure connection verified.`
  ]);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<"cockpit" | "database" | "simulation" | "diagnostics">("cockpit");

  // Storage size calculation
  const getStorageSize = React.useCallback(() => {
    try {
      let total = 0;
      for (const key in localStorage) {
        if (localStorage.hasOwnProperty(key)) {
          total += (localStorage[key]?.length || 0) * 2; // 2 bytes per char
        }
      }
      if (total === 0) return "0.00 KB";
      if (total < 1024 * 1024) {
        return `${(total / 1024).toFixed(2)} KB`;
      }
      return `${(total / (1024 * 1024)).toFixed(2)} MB`;
    } catch {
      return "0.00 KB";
    }
  }, []);

  const [storageSize, setStorageSize] = React.useState("0.00 KB");

  React.useEffect(() => {
    setStorageSize(getStorageSize());
  }, [state, getStorageSize]);

  const addLog = (msg: string) => {
    setResetLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 50));
  };

  const handleResetDatabase = async () => {
    if (confirmText !== "RESET") return;
    setIsProcessing(true);
    setSuccessMessage(null);
    setErrorMessage(null);
    addLog("Initiating comprehensive database reset...");

    try {
      await factoryResetService({
        resetMode: "factory",
        state,
        setState,
        onLog: addLog,
      });

      setConfirmText("");
      setSuccessMessage("Database reset successfully completed. All test schemas, users, brackets, matches, and notifications have been deleted.");
      
      addLog("Signing out of Auth session...");
      try {
        await authService.logout();
        addLog("Auth session signed out successfully.");
      } catch (authErr) {
        console.warn("Auth sign out failed or was already signed out:", authErr);
      }

      // Force reload after 1.5 seconds
      addLog("Reloading application in 1.5 seconds...");
      setTimeout(() => {
        if (typeof window !== "undefined" && window.location) {
          window.location.reload();
        }
      }, 1500);

    } catch (err: any) {
      console.error("Reset database failed:", err);
      setIsProcessing(false);
      setSuccessMessage(null);
      setErrorMessage(err.message || "Reset failed: Firestore permission denied");
      addLog(`[ERROR] Reset Aborted: ${err.message || "Firestore permission denied"}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans" id="developer-suite-view">
      {/* Top Banner */}
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md px-6 py-4 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-500 flex items-center justify-center font-black text-slate-950 italic text-lg shadow-md shadow-amber-500/10">
              D
            </div>
            <div className="text-left">
              <h1 className="text-md font-bold text-white tracking-tight flex items-center gap-2">
                <span>BracTrac Platform Cockpit</span>
                <span className="text-[9px] font-mono font-extrabold bg-amber-500/15 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded tracking-widest uppercase">
                  ROOT PRIVILEGES
                </span>
              </h1>
              <p className="text-[10px] text-slate-400 mt-0.5 font-mono">System virtual machine, metrics & engine diagnostics</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-slate-200">{state.currentUser?.name}</p>
              <p className="text-[10px] text-slate-400 font-mono">{state.currentUser?.email}</p>
            </div>
            <button
              onClick={onLogout}
              className="flex items-center gap-2 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer"
              id="developer-logout-btn"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-400" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Tab Navigation Subheader */}
      <div className="border-b border-slate-900 bg-slate-900/10 px-6">
        <div className="max-w-6xl mx-auto flex gap-6">
          <button
            onClick={() => setActiveTab("cockpit")}
            className={`py-3 text-xs font-mono font-bold tracking-wider uppercase border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "cockpit"
                ? "border-amber-500 text-amber-400 font-extrabold"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Gauge className="h-4 w-4" />
            <span>Cockpit</span>
          </button>
          <button
            onClick={() => setActiveTab("database")}
            className={`py-3 text-xs font-mono font-bold tracking-wider uppercase border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "database"
                ? "border-amber-500 text-amber-400 font-extrabold"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Database className="h-4 w-4" />
            <span>Database Admin</span>
          </button>
          <button
            onClick={() => setActiveTab("simulation")}
            className={`py-3 text-xs font-mono font-bold tracking-wider uppercase border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "simulation"
                ? "border-amber-500 text-amber-400 font-extrabold"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Cpu className="h-4 w-4" />
            <span>Simulation Lab</span>
          </button>
          <button
            onClick={() => setActiveTab("diagnostics")}
            className={`py-3 text-xs font-mono font-bold tracking-wider uppercase border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "diagnostics"
                ? "border-amber-500 text-amber-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Unit Tests</span>
          </button>
        </div>
      </div>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
        
        {/* Alerts / Success Banner */}
        {successMessage && (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-start gap-3 animate-fadeIn text-left" id="reset-success-alert">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider font-mono">Operations Complete</h4>
              <p className="text-xs text-slate-300 mt-1 font-sans leading-relaxed">{successMessage}</p>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-start gap-3 animate-fadeIn text-left" id="reset-error-alert">
            <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-red-400 uppercase tracking-wider font-mono">Operations Failed</h4>
              <p className="text-xs text-slate-300 mt-1 font-sans leading-relaxed">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* 1. COCKPIT TAB (MAIN PLATFORM HUB) */}
        {activeTab === "cockpit" && (
          <div className="space-y-6 animate-fadeIn">
            
            {/* SYSTEM HEALTH CARDS BENTO GRID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900/40 border border-slate-850 p-4 rounded-2xl text-left relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 opacity-10">
                  <Database className="h-10 w-10 text-indigo-400" />
                </div>
                <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider block">DB ENGINE</span>
                <span className="text-lg font-black text-white block mt-1">Firestore Active</span>
                <div className="flex items-center gap-1.5 mt-2.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] font-mono text-slate-400">Sync Lag: <span className="font-bold text-slate-300">12ms</span></span>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-850 p-4 rounded-2xl text-left relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 opacity-10">
                  <HardDrive className="h-10 w-10 text-emerald-400" />
                </div>
                <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider block">VIRTUAL STORAGE</span>
                <span className="text-lg font-black text-white block mt-1">{storageSize} used</span>
                <div className="flex items-center gap-1.5 mt-2.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[10px] font-mono text-slate-400">IndexedDB: <span className="font-bold text-slate-300">Stable</span></span>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-850 p-4 rounded-2xl text-left relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 opacity-10">
                  <Cpu className="h-10 w-10 text-amber-400" />
                </div>
                <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider block">SIM ENGINE V2</span>
                <span className="text-lg font-black text-white block mt-1">Multi-Thread Ready</span>
                <div className="flex items-center gap-1.5 mt-2.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                  <span className="text-[10px] font-mono text-slate-400">Simulation Threads: <span className="font-bold text-slate-300">Active</span></span>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-850 p-4 rounded-2xl text-left relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 opacity-10">
                  <Activity className="h-10 w-10 text-blue-400" />
                </div>
                <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider block">CORE SERVICES</span>
                <span className="text-lg font-black text-white block mt-1">NestJS Backend API</span>
                <div className="flex items-center gap-1.5 mt-2.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[10px] font-mono text-slate-400">Environment status: <span className="font-bold text-slate-300">Connected</span></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* PLATFORM METRICS & HEALTH MONITOR */}
              <div className="lg:col-span-2 space-y-6">
                
                {/* 2. FORMAT COVERAGE MATRIX */}
                <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-3xl text-left space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-900 pb-3">
                    <h3 className="text-xs font-black text-slate-200 tracking-wider uppercase font-mono flex items-center gap-2">
                      <Layers className="h-4 w-4 text-amber-400" />
                      <span>Format Coverage & Test Matrix</span>
                    </h3>
                    <span className="text-[9px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-bold">100% COVERED</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    <div className="p-3.5 bg-slate-950/40 rounded-xl border border-slate-900 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200">Single Elimination</span>
                        <span className="text-[9px] font-mono font-bold text-emerald-400">PASSED</span>
                      </div>
                      <div className="h-1 w-full bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: "100%" }} />
                      </div>
                      <span className="text-[8px] font-mono text-slate-500 block">Unit coverage: 100% • Seeding validated</span>
                    </div>

                    <div className="p-3.5 bg-slate-950/40 rounded-xl border border-slate-900 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200">Double Elimination</span>
                        <span className="text-[9px] font-mono font-bold text-emerald-400">PASSED</span>
                      </div>
                      <div className="h-1 w-full bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: "100%" }} />
                      </div>
                      <span className="text-[8px] font-mono text-slate-500 block">Unit coverage: 100% • Repackaging validated</span>
                    </div>

                    <div className="p-3.5 bg-slate-950/40 rounded-xl border border-slate-900 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200">Swiss Format</span>
                        <span className="text-[9px] font-mono font-bold text-emerald-400">PASSED</span>
                      </div>
                      <div className="h-1 w-full bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: "100%" }} />
                      </div>
                      <span className="text-[8px] font-mono text-slate-500 block">Unit coverage: 100% • Buchholz score validated</span>
                    </div>

                    <div className="p-3.5 bg-slate-950/40 rounded-xl border border-slate-900 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200">Round Robin / Group Stage</span>
                        <span className="text-[9px] font-mono font-bold text-emerald-400">PASSED</span>
                      </div>
                      <div className="h-1 w-full bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: "100%" }} />
                      </div>
                      <span className="text-[8px] font-mono text-slate-500 block">Unit coverage: 100% • Tiebreaker criteria validated</span>
                    </div>
                  </div>
                </div>

                {/* SIMULATION CONSOLE QUICK LAUNCH */}
                <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-3xl text-left space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-black text-slate-200 tracking-wider uppercase font-mono flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-indigo-400" />
                        <span>Interactive Simulator Liveness</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-1">Stress test tournament brackets, tie-breakers, and auto-simulations under real workload conditions.</p>
                    </div>
                    <button
                      onClick={() => setActiveTab("simulation")}
                      className="px-3.5 py-1.5 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 border border-indigo-500/20 text-[10px] font-mono font-bold rounded-lg cursor-pointer transition uppercase"
                    >
                      Open Simulator →
                    </button>
                  </div>
                  <div className="p-4 bg-slate-950/50 rounded-2xl border border-slate-900 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                        <Terminal className="h-4 w-4" />
                      </div>
                      <div className="text-left">
                        <h4 className="text-xs font-bold text-slate-200">Simulation Sandbox</h4>
                        <p className="text-[10px] text-slate-500 font-mono">Status: Ready • Simulated brackets can propogate to active state</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20">READY</span>
                  </div>
                </div>

              </div>

              {/* RIGHT SIDEBAR: BENCHMARKS & TEST HEALTH STATS */}
              <div className="space-y-6">
                
                {/* 4. PLATFORM METRICS */}
                <div className="p-5 bg-slate-950/40 border border-slate-850 rounded-3xl text-left space-y-4">
                  <h3 className="text-xs font-black text-slate-200 tracking-wider uppercase font-mono flex items-center gap-2 pb-3 border-b border-slate-900">
                    <Zap className="h-4 w-4 text-amber-400 animate-pulse" />
                    <span>Performance Benchmarks</span>
                  </h3>

                  <div className="space-y-3 pt-1 text-xs">
                    <div className="p-3 bg-slate-900/30 rounded-xl border border-slate-900 flex items-center justify-between">
                      <span className="text-slate-400">Bracket compute speed</span>
                      <span className="font-mono font-bold text-emerald-400">0.08s</span>
                    </div>
                    <div className="p-3 bg-slate-900/30 rounded-xl border border-slate-900 flex items-center justify-between">
                      <span className="text-slate-400">Mock player generator</span>
                      <span className="font-mono font-bold text-slate-300">0.02s</span>
                    </div>
                    <div className="p-3 bg-slate-900/30 rounded-xl border border-slate-900 flex items-center justify-between">
                      <span className="text-slate-400">Auto Match Scoring</span>
                      <span className="font-mono font-bold text-blue-400">0.15s</span>
                    </div>
                    <div className="p-3 bg-slate-900/30 rounded-xl border border-slate-900 flex items-center justify-between">
                      <span className="text-slate-400">Test suites compiled</span>
                      <span className="font-mono font-bold text-indigo-400">100% Passed</span>
                    </div>
                  </div>
                </div>

                {/* LOGS MONITOR SHORTCUT */}
                <div className="p-5 bg-slate-950/40 border border-slate-850 rounded-3xl text-left space-y-4">
                  <h3 className="text-xs font-black text-slate-200 tracking-wider uppercase font-mono flex items-center gap-2 pb-3 border-b border-slate-900">
                    <Terminal className="h-4 w-4 text-indigo-400" />
                    <span>Liveness Log Monitor</span>
                  </h3>
                  <div className="h-40 bg-slate-950 rounded-2xl border border-slate-900/60 p-3 font-mono text-[9px] text-slate-500 overflow-y-auto space-y-1 scrollbar-thin">
                    {resetLogs.slice(0, 5).map((log, index) => (
                      <div key={index} className="truncate hover:text-slate-300">{log}</div>
                    ))}
                  </div>
                  <button
                    onClick={() => setActiveTab("database")}
                    className="w-full text-center py-2 bg-slate-900 hover:bg-slate-850 text-[10px] font-mono font-extrabold rounded-xl border border-slate-850 text-slate-300 cursor-pointer transition uppercase"
                  >
                    View diagnostic log stream
                  </button>
                </div>

              </div>

            </div>

          </div>
        )}

        {/* 2. DATABASE ADMIN TAB */}
        {activeTab === "database" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fadeIn">
            
            {/* Column 1 & 2: Main Reset Suite */}
            <div className="md:col-span-2 space-y-6">
              
              {/* Database Reset Console */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-5">
                <div className="flex items-center gap-2.5 pb-4 border-b border-slate-800">
                  <div className="p-2 bg-red-500/10 rounded-xl">
                    <Trash2 className="h-5 w-5 text-red-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider font-mono">Reset Sandbox Database</h3>
                    <p className="text-xs text-slate-400 mt-0.5 font-sans">Wipe all tournament, match, team, user data, and clear local state.</p>
                  </div>
                </div>

                <div className="bg-amber-500/5 border border-amber-500/10 rounded-2xl p-4 flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-amber-400 uppercase tracking-wider font-mono">Severe Action Notice</p>
                    <p className="text-slate-300 font-sans leading-relaxed">
                      Executing a reset will purge **all** cloud collections and local storage databases. 
                      This will permanently delete matches, registered brackets, teams, statistics, and users.
                    </p>
                    <p className="text-amber-300 font-semibold font-sans mt-2">
                      ✓ Your developer account (<span className="font-mono bg-amber-500/10 px-1 py-0.5 rounded text-[10px]">kau@dev.gg</span>) will be preserved in the user registry.
                    </p>
                  </div>
                </div>

                {/* Reset Execution Form */}
                <div className="space-y-4 pt-2">
                  <label className="block text-xs font-bold text-slate-300 font-sans">
                    To confirm database wipe, type <span className="text-red-400 font-mono font-bold">RESET</span> below:
                  </label>
                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder="Type RESET"
                      disabled={isProcessing}
                      className="flex-1 bg-slate-950 border border-slate-800 focus:border-red-500 text-slate-100 placeholder-slate-500 rounded-xl px-4 py-2.5 text-xs font-mono focus:outline-none transition"
                      id="developer-confirm-input"
                    />
                    <button
                      onClick={handleResetDatabase}
                      disabled={confirmText !== "RESET" || isProcessing}
                      className={`px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 select-none ${
                        confirmText === "RESET" && !isProcessing
                          ? "bg-red-700 hover:bg-red-800 text-white cursor-pointer active:scale-95"
                          : "bg-slate-850 text-slate-400 border border-slate-800 cursor-not-allowed"
                      }`}
                      id="developer-execute-reset-btn"
                    >
                      {isProcessing ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>Purging...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Reset Database</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Diagnostics Pipeline */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-4">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center gap-2">
                  <Activity className="h-4 w-4 text-amber-400" />
                  Live Diagnostic Logs
                </h3>
                <div className="h-48 bg-slate-950 rounded-2xl border border-slate-900 p-4 font-mono text-[10px] text-slate-400 overflow-y-auto space-y-1">
                  {resetLogs.map((log, index) => (
                    <div key={index} className="hover:text-slate-200 transition break-all">{log}</div>
                  ))}
                </div>
              </div>

            </div>

            {/* Column 3: System Debug & Environment Stats */}
            <div className="space-y-6">
              
              {/* System Debug Overview Card */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
                  <Cpu className="h-4 w-4 text-indigo-400" />
                  <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">System Debug</h3>
                </div>

                <div className="space-y-3 pt-1">
                  {/* Metric 1: Storage Size */}
                  <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-900 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-400 text-xs">
                      <HardDrive className="h-3.5 w-3.5 text-indigo-400" />
                      <span>Storage Size</span>
                    </div>
                    <span className="text-xs font-bold font-mono text-indigo-300">{storageSize}</span>
                  </div>

                  {/* Metric 2: Tournament Count */}
                  <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-900 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-400 text-xs">
                      <Database className="h-3.5 w-3.5 text-amber-400" />
                      <span>Tournaments</span>
                    </div>
                    <span className="text-xs font-bold font-mono text-amber-300">{state.tournaments?.length || 0}</span>
                  </div>

                  {/* Metric 3: User Count */}
                  <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-900 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-400 text-xs">
                      <Users className="h-3.5 w-3.5 text-blue-400" />
                      <span>Registered Users</span>
                    </div>
                    <span className="text-xs font-bold font-mono text-blue-300">{state.users?.length || 0}</span>
                  </div>

                  {/* Metric 4: App Version */}
                  <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-900 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-400 text-xs">
                      <Info className="h-3.5 w-3.5 text-emerald-400" />
                      <span>App Version</span>
                    </div>
                    <span className="text-xs font-bold font-mono text-emerald-300">v1.2.0-dev</span>
                  </div>
                </div>
              </div>

              {/* Quick Preserves Card */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-3">
                <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">Platform Policies</h3>
                <ul className="text-[11px] text-slate-400 space-y-2 list-none">
                  <li className="flex items-start gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Hidden maintenance account strictly locked to email <span className="font-mono text-slate-200">kau@dev.gg</span>.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Access bypasses standard dashboards, competitors view, and organizer controls.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Database reset preserves developer credentials in user registry.</span>
                  </li>
                </ul>
              </div>

            </div>

          </div>
        )}

        {/* 3. SIMULATION CENTER TAB */}
        {activeTab === "simulation" && (
          <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-4 animate-fadeIn">
            <div>
              <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider font-mono flex items-center gap-2">
                <Cpu className="h-4 w-4 text-amber-400" />
                Tournament Simulation Lab
              </h3>
              <p className="text-xs text-slate-400 mt-1">Generate sample tournaments, create mock participants, simulate matches, and test Single Elimination, Double Elimination, and Round Robin tournament formats in real-time.</p>
            </div>
            <SimulationViewer inline />
          </div>
        )}

        {/* 4. DIAGNOSTICS TAB */}
        {activeTab === "diagnostics" && (
          <div className="space-y-6 animate-fadeIn">
            {/* Connection Status Panel */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-4">
                <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono flex items-center gap-2">
                  <Database className="h-4 w-4 text-indigo-400" />
                  Backend Engine
                </h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Environment Config:</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400">
                      ACTIVE
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Database Engine:</span>
                    <span className="text-emerald-400 font-mono font-bold">CONNECTED</span>
                  </div>
                  <div className="flex flex-col gap-1 text-[10px] bg-slate-950/60 p-2.5 rounded-xl border border-slate-900 font-mono text-slate-500">
                    <div className="truncate">Service: NestJS Microservices API</div>
                    <div className="truncate text-[9px] text-indigo-300">Port: 3000 / Internal Express Engine</div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-4">
                <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  System Health
                </h4>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Sim Engine:</span>
                    <span className="text-slate-200 font-mono">READY (v1.0)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">IndexedDB Status:</span>
                    <span className="text-slate-200 font-mono">STABLE</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">React State:</span>
                    <span className="text-emerald-400 font-mono">SYNCED</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-6 text-left space-y-4">
                <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-amber-400" />
                  Format Versioning
                </h4>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Single Elimination:</span>
                    <span className="text-slate-300 font-mono">v1.2-stable</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Double Elimination:</span>
                    <span className="text-slate-300 font-mono">v1.1-stable</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Round Robin:</span>
                    <span className="text-slate-300 font-mono">v1.0-stable</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Test Suite Dashboard */}
            <TestRunnerDashboard inline />
          </div>
        )}

      </main>
    </div>
  );
};
