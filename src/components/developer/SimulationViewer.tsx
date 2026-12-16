/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Shield, Sparkles, X, Activity, RefreshCw } from "lucide-react";
import { SimulationResult, SimulationConfig } from "../../simulator/SimulationTypes";
import { TournamentSimulationEngine } from "../../simulator/SimulationEngine";
import { SimulationToolbar } from "./SimulationToolbar";
import { SimulationHistory } from "./SimulationHistory";
import { SimulationDetails } from "./SimulationDetails";
import { SimulationReplay } from "./SimulationReplay";

interface SimulationViewerProps {
  onClose?: () => void;
  inline?: boolean;
}

export const SimulationViewer: React.FC<SimulationViewerProps> = ({ onClose, inline = false }) => {
  // Defensive Role Check (Developer Only)
  const isAuthorized = React.useMemo(() => {
    const isDevEnv = !!(
      (typeof process !== "undefined" && (process.env?.NODE_ENV === "development" || process.env?.NODE_ENV === "test")) ||
      ((import.meta as any).env?.DEV)
    );
    if (isDevEnv) {
      return true;
    }

    try {
      const savedStateStr = typeof window !== "undefined" ? localStorage.getItem("bracket_champ_state") : null;
      if (savedStateStr) {
        const savedState = JSON.parse(savedStateStr);
        const user = savedState.currentUser;
        if (user) {
          const email = user.email?.toLowerCase();
          const role = user.role;
          const platformRoles = user.platformRoles || [];
          const isDevEmail = email === "kau@dev.gg" || email === "kau@bc" || email === "kau@bc.dev";
          const isDevRole = role === "DEVELOPER" || platformRoles.includes("DEVELOPER");
          return isDevEmail && isDevRole;
        }
      }
    } catch (e) {
      console.error("Defensive security check error in SimulationViewer:", e);
    }
    return false;
  }, []);

  const [simulations, setSimulations] = React.useState<SimulationResult[]>([]);
  const [selectedSimId, setSelectedSimId] = React.useState<string | null>(null);
  const [activeView, setActiveView] = React.useState<"history" | "details" | "replay">("history");
  const [isSimulating, setIsSimulating] = React.useState<boolean>(false);

  // Search & Filters state
  const [searchTerm, setSearchTerm] = React.useState<string>("");
  const [formatFilter, setFormatFilter] = React.useState<string>("All");
  const [statusFilter, setStatusFilter] = React.useState<string>("All");

  // Keep a single instance of TournamentSimulationEngine in memory
  const simEngineRef = React.useRef<TournamentSimulationEngine | null>(null);
  if (!simEngineRef.current) {
    simEngineRef.current = new TournamentSimulationEngine();
  }

  // Pre-generate 1 single simulation on mount if list is empty to provide instant preview
  React.useEffect(() => {
    const prefill = async () => {
      if (!isAuthorized) return;
      if (simulations.length === 0 && simEngineRef.current) {
        setIsSimulating(true);
        try {
          const defaultConfig: SimulationConfig = {
            tournamentId: "initial-demo-seed",
            name: "Initial Simulated Single Elimination",
            format: "Single Elimination" as any,
            participantCount: 8,
            isTeamBased: false,
            randomizeScores: true,
            allowCompletedEdit: false,
            seedMethod: "Random"
          };
          const res = await simEngineRef.current.runSingle(defaultConfig);
          setSimulations([res]);
        } catch (e) {
          console.error("Failed to run initial mock simulation:", e);
        } finally {
          setIsSimulating(false);
        }
      }
    };
    prefill();
  }, [isAuthorized]);

  const handleRunSimulation = async (config: SimulationConfig) => {
    if (isSimulating || !simEngineRef.current) return;
    setIsSimulating(true);
    try {
      const res = await simEngineRef.current.runSingle(config);
      setSimulations((prev) => [res, ...prev].slice(0, 20));
      // Immediately open the simulation result in Replay view (which defaults to completed Auto mode)
      setSelectedSimId(res.simulationId);
      setActiveView("replay");
    } catch (e) {
      console.error("Simulation run failed:", e);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleRunBatch = async (config: SimulationConfig, count: number) => {
    if (isSimulating || !simEngineRef.current) return;
    setIsSimulating(true);
    try {
      const batchCount = Math.min(50, Math.max(2, count));
      const results: SimulationResult[] = [];
      for (let i = 0; i < batchCount; i++) {
        const customConfig = {
          ...config,
          tournamentId: `${config.tournamentId || "batch"}-run-${i}-${Math.random().toString(36).substring(2, 6)}`
        };
        const res = await simEngineRef.current.runSingle(customConfig);
        results.push(res);
      }
      setSimulations((prev) => [...results, ...prev].slice(0, 20));
      setActiveView("history");
      setSelectedSimId(null);
    } catch (e) {
      console.error("Batch simulation run failed:", e);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleClearHistory = () => {
    setSimulations([]);
    setSelectedSimId(null);
    setActiveView("history");
  };

  // Handle ESC key to close the simulation viewer
  React.useEffect(() => {
    if (inline || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [inline, onClose]);

  const handleExportHistory = () => {
    if (simulations.length === 0) return;
    const payload = JSON.stringify(simulations, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bractrac-simulations-history-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDeleteSim = (id: string) => {
    setSimulations((prev) => prev.filter((sim) => sim.simulationId !== id));
    if (selectedSimId === id) {
      setSelectedSimId(null);
      setActiveView("history");
    }
  };

  const handleViewDetails = (id: string) => {
    setSelectedSimId(id);
    setActiveView("details");
  };

  const handleReplay = (id: string) => {
    setSelectedSimId(id);
    setActiveView("replay");
  };

  const selectedSimulation = React.useMemo(() => {
    return simulations.find((sim) => sim.simulationId === selectedSimId);
  }, [simulations, selectedSimId]);

  // Filtered simulations list for rendering
  const filteredSimulations = React.useMemo(() => {
    return simulations.filter((sim) => {
      // Search
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch =
        sim.simulationId.toLowerCase().includes(searchLower) ||
        (sim.summary?.championName?.toLowerCase() || "").includes(searchLower);

      // Format filter
      const matchesFormat = formatFilter === "All" || sim.config.format === formatFilter;

      // Status filter
      const isFailed = sim.status === "FAILED" || (sim.summary && !sim.summary.validationPassed);
      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "PASS" && !isFailed) ||
        (statusFilter === "FAIL" && isFailed);

      return matchesSearch && matchesFormat && matchesStatus;
    });
  }, [simulations, searchTerm, formatFilter, statusFilter]);

  if (!isAuthorized) {
    const unauthCard = (
      <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl max-w-md mx-auto text-center space-y-4 shadow-2xl my-12" id="sim-unauthorized-card">
        <Shield className="h-12 w-12 text-red-400 mx-auto animate-pulse" />
        <h3 className="text-sm font-extrabold text-slate-200 uppercase tracking-widest font-mono">Access Denied</h3>
        <p className="text-xs text-slate-400 font-sans">The Simulation Workbench is strictly reserved for the DEVELOPER role.</p>
        {!inline && onClose && (
          <button onClick={onClose} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl transition mt-2 cursor-pointer">
            Close
          </button>
        )}
      </div>
    );

    if (inline) {
      return unauthCard;
    }

    return (
      <div 
        className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-md flex items-start justify-center p-4 sm:p-6 py-12 md:py-16 cursor-pointer" 
        id="sim-viewer-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget && onClose) {
            onClose();
          }
        }}
      >
        <div className="cursor-default w-full max-w-md">
          {unauthCard}
        </div>
      </div>
    );
  }

  const innerContent = (
    <div className={`bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-6xl overflow-hidden relative ${inline ? '' : 'shadow-2xl'}`} id="sim-viewer-deck">
      
      {/* Navigation / Header Bar */}
      <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/30 shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-amber-600/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shadow-md">
            <Activity className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-extrabold text-white tracking-tight font-mono uppercase">Developer Simulation Workbench</h2>
              <span className="px-1.5 py-0.5 bg-slate-800 text-[8px] text-amber-400 font-mono font-bold tracking-widest uppercase rounded border border-slate-700">DEV MODE ONLY</span>
            </div>
            <p className="text-[10px] text-slate-400 font-sans leading-none">Evaluate and stress test brackets with in-memory tournament models. No DB writes.</p>
          </div>
        </div>
        {!inline && onClose && (
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 transition cursor-pointer rounded-xl"
            id="btn-close-sim-viewer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Action Status Bar */}
      {isSimulating && (
        <div className="bg-amber-600/10 border-b border-amber-500/20 px-6 py-2.5 flex items-center gap-2.5 text-xs text-amber-400 font-bold shrink-0 font-mono animate-pulse">
          <RefreshCw className="h-4 w-4 animate-spin shrink-0" />
          <span>Calculating tournament permutations, verifying constraints, and generating diagnostic logs...</span>
        </div>
      )}

      {/* Content View Controller */}
      <div className="p-6 space-y-6 bg-slate-900/40">
        {activeView === "history" ? (
          <div className="space-y-6">
            {/* Configuration Panel & Toolbar */}
            <SimulationToolbar
              onRunSimulation={handleRunSimulation}
              onRunBatch={handleRunBatch}
              onClearHistory={handleClearHistory}
              onExportHistory={handleExportHistory}
              searchTerm={searchTerm}
              onSearchChange={setSearchTerm}
              formatFilter={formatFilter}
              onFormatFilterChange={setFormatFilter}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              isSimulating={isSimulating}
            />

            {/* History Lists */}
            <SimulationHistory
              simulations={filteredSimulations}
              onViewDetails={handleViewDetails}
              onReplay={handleReplay}
              onDelete={handleDeleteSim}
            />
          </div>
        ) : activeView === "details" && selectedSimulation ? (
          <SimulationDetails
            simulation={selectedSimulation}
            onBack={() => setActiveView("history")}
          />
        ) : activeView === "replay" && selectedSimulation ? (
          <SimulationReplay
            simulation={selectedSimulation}
            onBack={() => setActiveView("history")}
          />
        ) : (
          <div className="text-center py-12 text-slate-500 font-mono">
            The selected view context is unavailable.
          </div>
        )}
      </div>
    </div>
  );

  if (inline) {
    return innerContent;
  }

  return (
    <div 
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-md flex items-start justify-center p-4 sm:p-6 py-12 md:py-16 cursor-pointer" 
      id="sim-viewer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      <div className="cursor-default w-full max-w-6xl">
        {innerContent}
      </div>
    </div>
  );
};
