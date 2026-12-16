/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { SmartNumberInput } from "../SmartNumberInput";
import { Play, Zap, RotateCcw, Download, Search, Filter } from "lucide-react";
import { TournamentFormat } from "../../types";
import { SimulationConfig } from "../../simulator/SimulationTypes";

interface SimulationToolbarProps {
  onRunSimulation: (config: SimulationConfig) => void;
  onRunBatch: (config: SimulationConfig, count: number) => void;
  onClearHistory: () => void;
  onExportHistory: () => void;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  formatFilter: string;
  onFormatFilterChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  isSimulating: boolean;
}

export const SimulationToolbar: React.FC<SimulationToolbarProps> = ({
  onRunSimulation,
  onRunBatch,
  onClearHistory,
  onExportHistory,
  searchTerm,
  onSearchChange,
  formatFilter,
  onFormatFilterChange,
  statusFilter,
  onStatusFilterChange,
  isSimulating
}) => {
  const [format, setFormat] = React.useState<TournamentFormat>(TournamentFormat.SINGLE_ELIMINATION);
  const [participantCount, setParticipantCount] = React.useState<number>(16);
  const [isTeamBased, setIsTeamBased] = React.useState<boolean>(false);
  const [randomizeScores, setRandomizeScores] = React.useState<boolean>(true);
  const [allowCompletedEdit, setAllowCompletedEdit] = React.useState<boolean>(false);
  const [seedMethod, setSeedMethod] = React.useState<"Random" | "Linear" | "Snake">("Random");
  const [customSeed, setCustomSeed] = React.useState<string>("");
  const [batchCount, setBatchCount] = React.useState<number>(10);

  const handleSingleClick = () => {
    const config: SimulationConfig = {
      tournamentId: customSeed.trim() || "sim-seed-" + Date.now(),
      name: `Simulated ${format} Tournament`,
      format,
      participantCount,
      isTeamBased,
      randomizeScores,
      allowCompletedEdit,
      seedMethod
    };
    onRunSimulation(config);
  };

  const handleBatchClick = () => {
    const config: SimulationConfig = {
      tournamentId: customSeed.trim() || "batch-seed-" + Date.now(),
      name: `Simulated ${format} Tournament`,
      format,
      participantCount,
      isTeamBased,
      randomizeScores,
      allowCompletedEdit,
      seedMethod
    };
    onRunBatch(config, batchCount);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-6 shadow-xl" id="sim-toolbar-container">
      {/* Configuration Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-sm font-extrabold text-white tracking-wide uppercase">Simulation Configuration</h3>
          <p className="text-xs text-slate-400">Configure parameters for memory-isolated simulation runs</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onClearHistory}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-850 text-slate-300 hover:text-white rounded-xl border border-slate-800 text-xs font-bold font-sans transition cursor-pointer flex items-center gap-1.5"
            id="btn-sim-clear"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Logs
          </button>
          <button
            onClick={onExportHistory}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-850 text-slate-300 hover:text-white rounded-xl border border-slate-800 text-xs font-bold font-sans transition cursor-pointer flex items-center gap-1.5"
            id="btn-sim-export"
          >
            <Download className="h-3.5 w-3.5" />
            Export Raw
          </button>
        </div>
      </div>

      {/* Main Parameters Setup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* Format Select */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tournament Format</label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as TournamentFormat)}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-amber-500"
            id="sim-config-format"
          >
            <option value={TournamentFormat.SINGLE_ELIMINATION}>Single Elimination</option>
            <option value={TournamentFormat.DOUBLE_ELIMINATION}>Double Elimination</option>
            <option value={TournamentFormat.SWISS}>Swiss System</option>
            <option value={TournamentFormat.ROUND_ROBIN}>Round Robin</option>
            <option value={TournamentFormat.GROUP_STAGE_PLAYOFFS}>Group Stage & Playoff</option>
            <option value={TournamentFormat.MULTI_STAGE}>Multi-Stage (Composite)</option>
          </select>
        </div>

        {/* Participant Count */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Participants ({participantCount})</label>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="4"
              max="64"
              step="2"
              value={participantCount}
              onChange={(e) => setParticipantCount(parseInt(e.target.value))}
              className="w-full accent-amber-500 h-1 bg-slate-850 rounded-lg cursor-pointer"
              id="sim-config-participants-slider"
            />
            <SmartNumberInput
              min={4}
              max={128}
              value={participantCount}
              onChange={(val) => setParticipantCount(val === "" ? 8 : val)}
              defaultValue={8}
              clearableDefaults={[8, 16, 32, 64]}
              className="w-12 px-1.5 py-1 bg-slate-950 border border-slate-800 rounded text-center text-xs font-bold text-white font-mono"
              id="sim-config-participants-input"
            />
          </div>
        </div>

        {/* Custom Seed */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Custom Seed (Optional)</label>
          <input
            type="text"
            value={customSeed}
            onChange={(e) => setCustomSeed(e.target.value)}
            placeholder="e.g. seed123"
            className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-medium text-white focus:outline-none focus:border-amber-500 placeholder-slate-500"
            id="sim-config-seed"
          />
        </div>

        {/* Run Controls */}
        <div className="flex items-end gap-2">
          <button
            onClick={handleSingleClick}
            disabled={isSimulating}
            className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition select-none cursor-pointer border ${
              isSimulating
                ? "bg-slate-850 border-slate-800 text-slate-400 cursor-not-allowed"
                : "bg-amber-700 hover:bg-amber-800 border-amber-600 text-white shadow-lg shadow-amber-950/20"
            }`}
            id="btn-run-single-sim"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run Simulation
          </button>
        </div>
      </div>

      {/* Advanced Settings */}
      <div className="p-3 bg-slate-950/40 border border-slate-800/60 rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-sans">
        <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white select-none">
          <input
            type="checkbox"
            checked={isTeamBased}
            onChange={(e) => setIsTeamBased(e.target.checked)}
            className="rounded border-slate-800 bg-slate-950 text-amber-500 focus:ring-amber-500 h-3.5 w-3.5"
            id="sim-chk-team"
          />
          Team-Based Roster
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white select-none">
          <input
            type="checkbox"
            checked={randomizeScores}
            onChange={(e) => setRandomizeScores(e.target.checked)}
            className="rounded border-slate-800 bg-slate-950 text-amber-500 focus:ring-amber-500 h-3.5 w-3.5"
            id="sim-chk-random-scores"
          />
          Randomize Scores
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white select-none">
          <input
            type="checkbox"
            checked={allowCompletedEdit}
            onChange={(e) => setAllowCompletedEdit(e.target.checked)}
            className="rounded border-slate-800 bg-slate-950 text-amber-500 focus:ring-amber-500 h-3.5 w-3.5"
            id="sim-chk-allow-edit"
          />
          Allow Override
        </label>
        <div className="flex items-center gap-2 text-slate-300">
          <span className="text-[10px] uppercase font-bold text-slate-400">Seed Method:</span>
          <select
            value={seedMethod}
            onChange={(e) => setSeedMethod(e.target.value as any)}
            className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-200 focus:outline-none"
            id="sim-select-seed-method"
          >
            <option value="Random">Random</option>
            <option value="Linear">Linear</option>
            <option value="Snake">Snake</option>
          </select>
        </div>
      </div>

      {/* Batch Simulation Control */}
      <div className="p-4 bg-slate-950/20 border border-slate-800/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-slate-200">Stress Testing & Batch Simulator</h4>
          <p className="text-[10px] text-slate-500 font-sans">Run the configured setup multiple times to aggregate win rates & find routing deadlocks</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
            <span>Runs:</span>
            <SmartNumberInput
              min={2}
              max={50}
              value={batchCount}
              onChange={(val) => setBatchCount(val === "" ? 10 : val)}
              defaultValue={10}
              clearableDefaults={[10, 5, 20, 50]}
              className="w-12 px-1.5 py-1 bg-slate-950 border border-slate-800 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-amber-500 font-mono"
              id="sim-batch-count-input"
            />
          </div>
          <button
            onClick={handleBatchClick}
            disabled={isSimulating}
            className={`px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl border border-indigo-500/30 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:bg-slate-850 disabled:border-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed`}
            id="btn-run-batch-sim"
          >
            <Zap className="h-3.5 w-3.5 fill-current" />
            Run Batch Stress Test
          </button>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-col sm:flex-row gap-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800/60">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search logs/history by simulation ID or champion..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-850 rounded-lg text-xs font-medium text-white focus:outline-none focus:border-amber-500 placeholder-slate-500"
            id="sim-history-search"
          />
        </div>
        <div className="flex gap-2">
          {/* Format filter */}
          <select
            value={formatFilter}
            onChange={(e) => onFormatFilterChange(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-950 border border-slate-850 rounded-lg text-xs font-bold text-slate-300 focus:outline-none focus:border-amber-500"
            id="sim-filter-format"
          >
            <option value="All">All Formats</option>
            <option value={TournamentFormat.SINGLE_ELIMINATION}>Single Elimination</option>
            <option value={TournamentFormat.DOUBLE_ELIMINATION}>Double Elimination</option>
            <option value={TournamentFormat.SWISS}>Swiss System</option>
            <option value={TournamentFormat.ROUND_ROBIN}>Round Robin</option>
            <option value={TournamentFormat.GROUP_STAGE_PLAYOFFS}>Group Stage & Playoff</option>
            <option value={TournamentFormat.MULTI_STAGE}>Multi-Stage</option>
          </select>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-950 border border-slate-850 rounded-lg text-xs font-bold text-slate-300 focus:outline-none focus:border-amber-500"
            id="sim-filter-status"
          >
            <option value="All">All Results</option>
            <option value="PASS">Passed Validation</option>
            <option value="FAIL">Failed Validation</option>
          </select>
        </div>
      </div>
    </div>
  );
};
