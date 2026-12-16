/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { DisputeCase, DisputeStatus, DisputePriority, DISPUTE_STATUS_LABELS, DISPUTE_PRIORITY_LABELS } from "./disputeTypes";
import { 
  Search, SlidersHorizontal, ArrowUpDown, ShieldAlert, AlertCircle, 
  Clock, ShieldCheck, ClipboardCheck, Eye, Calendar, HelpCircle 
} from "lucide-react";

interface DisputeCaseListProps {
  disputes: DisputeCase[];
  onSelectCase: (caseId: string) => void;
}

export const DisputeCaseList: React.FC<DisputeCaseListProps> = ({ disputes, onSelectCase }) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("ALL");
  const [sortBy, setSortBy] = React.useState<'DATE_DESC' | 'DATE_ASC' | 'PRIORITY_DESC'>('DATE_DESC');

  // Priority numerical scoring for sorting
  const getPriorityScore = (pri: DisputePriority): number => {
    switch (pri) {
      case 'CRITICAL': return 4;
      case 'HIGH': return 3;
      case 'NORMAL': return 2;
      case 'LOW': return 1;
      default: return 0;
    }
  };

  const filteredAndSorted = React.useMemo(() => {
    let list = [...disputes];

    // Filter by search term (case id, match id, reportedBy, incidentSummary)
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      list = list.filter(item => 
        item.id.toLowerCase().includes(term) ||
        item.matchId.toLowerCase().includes(term) ||
        item.reportedBy.toLowerCase().includes(term) ||
        item.incidentSummary.toLowerCase().includes(term) ||
        (item.assignedOfficialName && item.assignedOfficialName.toLowerCase().includes(term))
      );
    }

    // Filter by Status
    if (statusFilter !== "ALL") {
      list = list.filter(item => item.status === statusFilter);
    }

    // Filter by Priority
    if (priorityFilter !== "ALL") {
      list = list.filter(item => item.priority === priorityFilter);
    }

    // Sorting
    list.sort((a, b) => {
      if (sortBy === 'DATE_DESC') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'DATE_ASC') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === 'PRIORITY_DESC') {
        const scoreA = getPriorityScore(a.priority);
        const scoreB = getPriorityScore(b.priority);
        if (scoreB !== scoreA) {
          return scoreB - scoreA;
        }
        // tiebreaker by date newest
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return 0;
    });

    return list;
  }, [disputes, searchTerm, statusFilter, priorityFilter, sortBy]);

  const getPriorityBadgeClass = (pri: DisputePriority) => {
    switch (pri) {
      case 'CRITICAL': return 'bg-rose-500/10 border border-rose-500/20 text-rose-400';
      case 'HIGH': return 'bg-amber-500/10 border border-amber-500/15 text-amber-400';
      case 'NORMAL': return 'bg-blue-500/10 border border-blue-500/15 text-blue-400';
      default: return 'bg-slate-900 border border-slate-800 text-slate-400';
    }
  };

  const getStatusBadgeClass = (stat: DisputeStatus) => {
    switch (stat) {
      case 'OPEN': return 'bg-blue-950/40 border border-blue-900/50 text-blue-400';
      case 'UNDER_REVIEW': return 'bg-amber-950/40 border border-amber-900/40 text-amber-400';
      case 'AWAITING_EVIDENCE': return 'bg-indigo-950/40 border border-indigo-900/40 text-indigo-300';
      case 'RESOLVED': return 'bg-emerald-950/40 border border-emerald-900/40 text-emerald-400';
      case 'REJECTED': return 'bg-rose-950/40 border border-rose-900/40 text-rose-400';
      case 'CLOSED': return 'bg-slate-900 border border-slate-800 text-slate-500';
    }
  };

  return (
    <div className="space-y-4 font-sans text-left" id="dispute-case-list-container">
      {/* FILTER CONTROLS BAR */}
      <div className="bg-slate-950 border border-slate-850 p-4 rounded-2xl space-y-3.5">
        <div className="flex flex-col md:flex-row items-center gap-3">
          {/* Search */}
          <div className="w-full md:flex-1 relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Case ID, match ID, player names or incident details..."
              className="w-full pl-10 pr-4 h-10 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 focus:outline-none placeholder:text-slate-500 transition"
              id="disputes-search-input"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto scrollbar-none">
            {/* Status Selector */}
            <div className="flex items-center gap-1 shrink-0 bg-slate-900 border border-slate-800 px-3 h-10 rounded-xl">
              <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-transparent border-none text-xs text-slate-300 focus:outline-none font-semibold font-sans py-1 cursor-pointer"
                id="disputes-status-filter"
              >
                <option value="ALL">All States</option>
                <option value="OPEN">Open</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="AWAITING_EVIDENCE">Awaiting Evidence</option>
                <option value="RESOLVED">Resolved</option>
                <option value="REJECTED">Rejected</option>
                <option value="CLOSED">Closed/Archived</option>
              </select>
            </div>

            {/* Priority Selector */}
            <div className="flex items-center gap-1 shrink-0 bg-slate-900 border border-slate-800 px-3 h-10 rounded-xl">
              <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider">Severity:</span>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="bg-transparent border-none text-xs text-slate-300 focus:outline-none font-semibold font-sans py-1 cursor-pointer"
                id="disputes-priority-filter"
              >
                <option value="ALL">All Severities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="NORMAL">Normal</option>
                <option value="LOW">Low</option>
              </select>
            </div>

            {/* Sort Toggle */}
            <div className="flex items-center gap-1 shrink-0 bg-slate-900 border border-slate-800 px-3 h-10 rounded-xl">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent border-none text-xs text-slate-300 focus:outline-none font-semibold font-sans py-1 cursor-pointer"
                id="disputes-sort-selector"
              >
                <option value="DATE_DESC">Newest First</option>
                <option value="DATE_ASC">Oldest First</option>
                <option value="PRIORITY_DESC">Severity (Highest)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* DISPUTES TABLE / CARD CONTAINER */}
      {filteredAndSorted.length > 0 ? (
        <div className="bg-slate-950 border border-slate-850 rounded-2xl overflow-hidden" id="disputes-table-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-900 bg-slate-950 text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-4 px-5">Case ID</th>
                  <th className="py-4 px-4">Match ID</th>
                  <th className="py-4 px-4">Reporter</th>
                  <th className="py-4 px-4">Official</th>
                  <th className="py-4 px-4 text-center">Severity</th>
                  <th className="py-4 px-4 text-center">Status</th>
                  <th className="py-4 px-4 text-right">Created</th>
                  <th className="py-4 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {filteredAndSorted.map((dis) => {
                  const createdTimeStr = new Date(dis.createdAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  });

                  return (
                    <tr 
                      key={dis.id} 
                      className="hover:bg-slate-900/20 text-xs font-sans text-slate-300 transition group"
                      id={`dispute-row-${dis.id}`}
                    >
                      {/* Case ID */}
                      <td className="py-4 px-5 font-mono text-[10px] font-extrabold text-blue-400">
                        #{dis.id}
                      </td>

                      {/* Match ID */}
                      <td className="py-4 px-4 font-mono text-[10px] font-semibold text-slate-400">
                        {dis.matchId}
                      </td>

                      {/* Reporter */}
                      <td className="py-4 px-4 font-bold text-slate-200">
                        {dis.reportedBy}
                      </td>

                      {/* Official */}
                      <td className="py-4 px-4 text-xs font-medium text-slate-400">
                        {dis.assignedOfficialName || <span className="text-slate-500">None</span>}
                      </td>

                      {/* Priority */}
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block text-[8px] font-mono font-black uppercase px-2 py-0.5 rounded tracking-wide ${getPriorityBadgeClass(dis.priority)}`}>
                          {dis.priority}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block text-[8px] font-mono font-black uppercase px-2 py-0.5 rounded tracking-wide ${getStatusBadgeClass(dis.status)}`}>
                          {dis.status.replace('_', ' ')}
                        </span>
                      </td>

                      {/* Created */}
                      <td className="py-4 px-4 text-right text-[10px] font-mono font-bold text-slate-500">
                        {createdTimeStr}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-5 text-right">
                        <button
                          onClick={() => onSelectCase(dis.id)}
                          className="h-7 px-3 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 text-[10px] font-bold rounded-lg transition flex items-center justify-center gap-1 cursor-pointer float-right"
                          id={`btn-inspect-case-${dis.id}`}
                        >
                          <Eye className="h-3 w-3" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* PREMIUM EMPTY STATES (Requirement 13) */
        <div className="bg-slate-950 border border-slate-850 rounded-2xl p-12 text-center max-w-lg mx-auto space-y-4" id="disputes-empty-state">
          <div className="h-14 w-14 rounded-full bg-slate-900 border border-slate-800/80 flex items-center justify-center text-slate-500 mx-auto shadow-inner animate-pulse">
            <ClipboardCheck className="h-6 w-6 text-slate-400" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-black text-slate-100 tracking-tight">
              {disputes.length === 0 ? "All Clear: No Active Disputes" : "No Disputes Match Filters"}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {disputes.length === 0 
                ? "This tournament is executing without issues. Incident reports and rule disputes will be filed in this command center."
                : "Try relaxing search query parameters or choosing different severity and state filter settings."
              }
            </p>
          </div>
          {searchTerm || statusFilter !== "ALL" || priorityFilter !== "ALL" ? (
            <button
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("ALL");
                setPriorityFilter("ALL");
              }}
              className="px-4 h-9 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 text-xs font-bold rounded-xl transition cursor-pointer inline-block"
              id="btn-clear-disputes-filter"
            >
              Reset Filters
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};
