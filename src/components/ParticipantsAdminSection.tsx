import * as React from "react";
import { SmartNumberInput } from "./SmartNumberInput";
import { Download, UserPlus, Award, RotateCcw, Trash2 } from "lucide-react";
import { TournamentStatus, Participant } from "../types";

interface ParticipantsAdminSectionProps {
  tournament: any;
  currentUser: any;
  isOrganizer: boolean;
  status: any;
  isLocked: boolean;
  normalizedParticipants: any[];
  participants: any[];
  onUpdateTournament: (updated: any) => void;
  onSystemLog: (msg: string) => void;
  onViewProfile?: (id: string, type: "team" | "player", name: string) => void;
  handleToggleCheckIn: (pId: string) => void;
  handleApproveParticipant: (pId: string) => void;
  handleRejectParticipant: (pId: string) => void;
  handleBulkApprove?: (selectedIds?: string[]) => void | Promise<void>;
  handleBulkReject?: (selectedIds?: string[]) => void | Promise<void>;
  handleRemoveParticipant: (pId: string) => void;
  verifyPermission: (action?: 'edit' | 'generate' | 'report' | 'undo' | 'approve' | 'teams' | 'delete' | 'staff' | 'quick') => boolean;
}

export const ParticipantsAdminSection: React.FC<ParticipantsAdminSectionProps> = ({
  tournament,
  currentUser,
  isOrganizer,
  status,
  isLocked,
  normalizedParticipants,
  participants,
  onUpdateTournament,
  onSystemLog,
  onViewProfile,
  handleToggleCheckIn,
  handleApproveParticipant,
  handleRejectParticipant,
  handleBulkApprove: onBulkApproveProp,
  handleBulkReject: onBulkRejectProp,
  handleRemoveParticipant,
  verifyPermission,
}) => {
  // Local filtering states
  const [participantSearch, setParticipantSearch] = React.useState('');
  const [participantFilter, setParticipantFilter] = React.useState<'all' | 'approved' | 'pending' | 'rejected' | 'checked-in' | 'checked-out'>('all');
  const [selectedParticipantIds, setSelectedParticipantIds] = React.useState<string[]>([]);
  const [draggedPartId, setDraggedPartId] = React.useState<string | null>(null);
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [manualName, setManualName] = React.useState("");
  const [manualTeamName, setManualTeamName] = React.useState("");

  // Filtered lists calculated memoized
  const filteredParts = React.useMemo(() => {
    let list = normalizedParticipants;
    if (participantSearch.trim()) {
      const q = participantSearch.toLowerCase();
      list = list.filter(p => 
        p.name.toLowerCase().includes(q) || 
        (p.email && p.email.toLowerCase().includes(q)) || 
        (p.teamName && p.teamName.toLowerCase().includes(q))
      );
    }
    if (participantFilter === 'approved') {
      list = list.filter(p => p.registrationApproved || p.registrationStatus === 'Approved');
    } else if (participantFilter === 'pending') {
      list = list.filter(p => p.registrationStatus === 'Pending' || (!p.registrationApproved && p.registrationStatus !== 'Rejected'));
    } else if (participantFilter === 'rejected') {
      list = list.filter(p => p.registrationStatus === 'Rejected');
    } else if (participantFilter === 'checked-in') {
      list = list.filter(p => p.registrationApproved && p.checkedIn);
    } else if (participantFilter === 'checked-out') {
      list = list.filter(p => p.registrationApproved && !p.checkedIn);
    }
    return list;
  }, [normalizedParticipants, participantSearch, participantFilter]);

  // Bulk selection controls
  const isAllSelected = filteredParts.length > 0 && filteredParts.every(p => selectedParticipantIds.includes(p.id));
  
  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedParticipantIds(prev => prev.filter(id => !filteredParts.some(fp => fp.id === id)));
    } else {
      const toAdd = filteredParts.map(p => p.id);
      setSelectedParticipantIds(prev => Array.from(new Set([...prev, ...toAdd])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedParticipantIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  // Add participant manually
  const handleAddParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyPermission('teams')) return;
    if (!manualName.trim()) return;

    if (participants.length >= (tournament.maxParticipants || 32)) {
      alert("This tournament has already reached its maximum participant limit.");
      return;
    }

    const approvedCount = participants.filter(p => p.registrationApproved).length;

    const newPart: Participant = {
      id: `p-man-${Date.now()}`,
      name: manualName,
      email: `${manualName.toLowerCase().replace(/\s+/g, '')}@manual.com`,
      registrationApproved: true,
      teamName: manualTeamName.trim() || undefined,
      seed: approvedCount + 1,
      checkedIn: true,
      registrationIndex: participants.length
    };

    const updated = {
      ...tournament,
      participants: [...participants, newPart]
    };

    onUpdateTournament(updated);
    setManualName("");
    setManualTeamName("");
    setShowAddForm(false);
    onSystemLog(`Organizer manually added and approved "${newPart.name}".`);
  };

  // Bulk actions handlers
  const handleBulkApprove = async () => {
    if (!verifyPermission('approve')) return;
    if (selectedParticipantIds.length === 0) return;
    
    if (onBulkApproveProp) {
      await onBulkApproveProp(selectedParticipantIds);
      setSelectedParticipantIds([]);
      return;
    }

    for (const pId of selectedParticipantIds) {
      await handleApproveParticipant(pId);
    }
    setSelectedParticipantIds([]);
  };

  const handleBulkReject = async () => {
    if (!verifyPermission('approve')) return;
    if (selectedParticipantIds.length === 0) return;

    if (onBulkRejectProp) {
      await onBulkRejectProp(selectedParticipantIds);
      setSelectedParticipantIds([]);
      return;
    }

    for (const pId of selectedParticipantIds) {
      await handleRejectParticipant(pId);
    }
    setSelectedParticipantIds([]);
  };

  const handleBulkRemove = () => {
    if (!verifyPermission('teams')) return;
    if (selectedParticipantIds.length === 0) return;

    const updatedParts = participants.filter(p => !selectedParticipantIds.includes(p.id));

    // Re-assign seeds sequentially
    let approvedCounter = 0;
    const reseededParts = updatedParts.map(p => {
      if (p.registrationApproved) {
        approvedCounter++;
        return { ...p, seed: approvedCounter };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: reseededParts
    };
    onUpdateTournament(updated);
    setSelectedParticipantIds([]);
    onSystemLog(`Bulk removed ${selectedParticipantIds.length} participant(s).`);
  };

  const handleExportCSV = () => {
    if (filteredParts.length === 0) {
      alert("No participants to export.");
      return;
    }
    const headers = ["ID", "Name", "Email", "Team Name", "Seed", "Registration Status", "Check-In Status"];
    const rows = filteredParts.map(p => [
      p.id,
      p.name,
      p.email || "",
      p.teamName || "",
      p.seed !== undefined ? p.seed.toString() : "",
      p.registrationStatus || (p.registrationApproved ? "Approved" : "Pending"),
      p.checkedIn ? "Checked In" : "Awaiting"
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(","), ...rows.map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(","))].join("\n");
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${tournament.name.replace(/\s+/g, "_")}_participants_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onSystemLog(`Exported ${filteredParts.length} filtered participant(s) to CSV.`);
  };

  const handleAutoRenumberSeeds = () => {
    if (!verifyPermission('teams')) return;
    if (isLocked) {
      alert("Seeding is locked as tournament is live.");
      return;
    }
    const approved = [...participants.filter(p => p.registrationApproved)].sort((a, b) => (a.seed || 999) - (b.seed || 999));
    const pendingAndOthers = participants.filter(p => !p.registrationApproved);
    
    const updatedApproved = approved.map((p, idx) => ({
      ...p,
      seed: idx + 1
    }));

    const updated = {
      ...tournament,
      participants: [...updatedApproved, ...pendingAndOthers]
    };
    onUpdateTournament(updated);
    onSystemLog(`Auto-renumbered seeds sequentially from 1 to ${updatedApproved.length}.`);
  };

  const handleEditSeedManual = (pId: string, newSeedVal: number) => {
    if (!verifyPermission('teams')) return;
    if (isLocked) return;
    if (isNaN(newSeedVal) || newSeedVal <= 0) return;

    const targetApproved = participants.filter(p => p.registrationApproved);
    const maxSeed = targetApproved.length;
    const finalSeed = Math.min(newSeedVal, maxSeed);

    const oldSeed = participants.find(p => p.id === pId)?.seed;
    if (!oldSeed) return;

    const updatedParts = participants.map(p => {
      if (!p.registrationApproved) return p;
      if (p.id === pId) {
        return { ...p, seed: finalSeed };
      }
      if (p.seed === finalSeed) {
        return { ...p, seed: oldSeed };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: updatedParts
    };
    onUpdateTournament(updated);
    onSystemLog(`Manually set seed of competitor to ${finalSeed} (swapped with previous seed holder).`);
  };

  // Drag-and-drop mechanics
  const handleDragStart = (e: React.DragEvent, id: string) => {
    if (isLocked || status !== TournamentStatus.SETUP) {
      e.preventDefault();
      return;
    }
    setDraggedPartId(id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDropParticipantRow = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedPartId || draggedPartId === targetId) return;

    const sourcePart = participants.find(p => p.id === draggedPartId);
    const targetPart = participants.find(p => p.id === targetId);

    if (!sourcePart || !targetPart || !sourcePart.registrationApproved || !targetPart.registrationApproved) return;

    const sourceSeed = sourcePart.seed;
    const targetSeed = targetPart.seed;

    if (sourceSeed === undefined || targetSeed === undefined) return;

    const updatedParts = participants.map(p => {
      if (p.id === draggedPartId) {
        return { ...p, seed: targetSeed };
      }
      if (p.id === targetId) {
        return { ...p, seed: sourceSeed };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: updatedParts
    };
    onUpdateTournament(updated);
    setDraggedPartId(null);
    onSystemLog(`Reseeded via drag-and-drop: swapped seeds of "${sourcePart.name}" and "${targetPart.name}".`);
  };

  return (
    <div className="space-y-6" id="participants-tab-content">
      {/* 1. FILTER & SEARCH CONTROL BLOCK */}
      <div className="border border-slate-800 bg-slate-950 p-5 rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-200">Participants & Roster Management</h3>
            <p className="text-xs text-slate-500 font-sans mt-0.5">
              Search, filter, bulk manage approvals, export CSV, and adjust seeding orders.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 font-medium transition cursor-pointer"
              title="Export filtered participants to CSV"
              type="button"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              <span>Export CSV</span>
            </button>

            {isOrganizer && status === TournamentStatus.SETUP && !isLocked && (
              <button
                onClick={() => setShowAddForm(!showAddForm)}
                className="flex items-center gap-1.5 px-3 py-2 bg-blue-700 hover:bg-blue-800 rounded-xl text-xs font-bold text-white transition shadow cursor-pointer"
                type="button"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Manual Entry</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter and Search Input Deck */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <input
              type="text"
              placeholder="Search by competitor name, email, or team..."
              value={participantSearch}
              onChange={(e) => setParticipantSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-100 outline-none focus:border-blue-600 transition"
            />
          </div>
          <div>
            <select
              value={participantFilter}
              onChange={(e) => setParticipantFilter(e.target.value as any)}
              className="w-full rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-600 cursor-pointer"
            >
              <option value="all">All Registrants ({normalizedParticipants.length})</option>
              <option value="approved">Approved ({normalizedParticipants.filter(p => p.registrationApproved).length})</option>
              <option value="pending">Pending ({normalizedParticipants.filter(p => !p.registrationApproved && p.registrationStatus !== 'Rejected').length})</option>
              <option value="rejected">Rejected ({normalizedParticipants.filter(p => p.registrationStatus === 'Rejected').length})</option>
              <option value="checked-in">Checked-In ({normalizedParticipants.filter(p => p.registrationApproved && p.checkedIn).length})</option>
              <option value="checked-out">Awaiting Check-In ({normalizedParticipants.filter(p => p.registrationApproved && !p.checkedIn).length})</option>
            </select>
          </div>
        </div>

        {/* Expandable Manual Add Form */}
        {showAddForm && (
          <div className="pt-4 border-t border-slate-850 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">
              Add New Competitor Details
            </h4>
            <form onSubmit={handleAddParticipant} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider font-mono text-slate-500 font-bold">Name / Competitor</label>
                <input
                  type="text"
                  placeholder="e.g. Sentinels Esports"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-blue-600 transition"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider font-mono text-slate-500 font-bold">Team / Organization (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. SEN"
                  value={manualTeamName}
                  onChange={(e) => setManualTeamName(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-blue-600 transition"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-blue-700 py-2 text-xs font-bold text-white hover:bg-blue-800 transition font-sans cursor-pointer"
                >
                  Save & Approve Entry
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* 2. BULK ACTIONS TOOLBAR */}
      {isOrganizer && selectedParticipantIds.length > 0 && (
        <div className="p-4 bg-blue-950/20 border border-blue-800/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
          <span className="text-xs text-blue-300 font-semibold font-mono">
            {selectedParticipantIds.length} participant(s) selected
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleBulkApprove}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-xs transition cursor-pointer"
            >
              Approve Selected
            </button>
            <button
              onClick={handleBulkReject}
              className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg text-xs transition cursor-pointer"
            >
              Reject Selected
            </button>
            <button
              onClick={handleBulkRemove}
              className="px-3 py-1.5 bg-red-700 hover:bg-red-800 text-white font-bold rounded-lg text-xs transition cursor-pointer"
            >
              Remove Selected
            </button>
            <button
              onClick={() => setSelectedParticipantIds([])}
              className="px-3 py-1.5 border border-slate-800 bg-slate-900 text-slate-400 rounded-lg text-xs hover:text-white transition cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* 3. SEEDING & REORDERING ALERTS (Before tournament start) */}
      {isOrganizer && status === TournamentStatus.SETUP && !isLocked && (
        <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Award className="h-4 w-4 text-amber-400" />
              Roster Seeding Dashboard
            </h4>
            <p className="text-[11px] text-slate-500 leading-normal font-sans">
              Drag-and-drop rows to reorder seeds natively, click seed numbers to edit manually, or auto-renumber seeds.
            </p>
          </div>
          <div>
            <button
              onClick={handleAutoRenumberSeeds}
              className="px-3 py-2 bg-slate-900 border border-slate-800 text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-800 transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-blue-400" />
              <span>Auto-Renumber Seeds</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. MAIN PARTICIPANTS LIST TABLE */}
      <div className="border border-slate-800 bg-slate-950/20 rounded-2xl overflow-hidden shadow-xl" id="primary-participants-section">
        <div className="p-5 border-b border-slate-850 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-200">
            Filtered Roster Competitors ({filteredParts.length})
          </h3>
          {isOrganizer && status === TournamentStatus.SETUP && isLocked && (
            <span className="text-[10px] font-mono text-amber-400 uppercase tracking-wider bg-amber-950/20 px-2 py-0.5 rounded border border-amber-900/30">
              🔒 Seeding Locked (Tournament Live)
            </span>
          )}
        </div>

        {filteredParts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans">
              <thead>
                <tr className="border-b border-slate-800 font-mono text-[10px] text-slate-500 uppercase bg-slate-950/50">
                  {isOrganizer && (
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={isAllSelected}
                        onChange={toggleSelectAll}
                        className="rounded bg-slate-900 border-slate-800 text-blue-600 focus:ring-0 focus:ring-offset-0 cursor-pointer h-3.5 w-3.5"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Seed Position</th>
                  <th className="py-3 px-4">Competitor Details</th>
                  <th className="py-3 px-4">Team Column</th>
                  <th className="py-3 px-4">Registration Status</th>
                  <th className="py-3 px-4">Check-In Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850">
                {filteredParts.map((p) => {
                  const isChecked = p.checkedIn;
                  const isSelected = selectedParticipantIds.includes(p.id);
                  const regApproved = p.registrationApproved || p.registrationStatus === 'Approved';

                  return (
                    <tr
                      key={p.id}
                      draggable={isOrganizer && status === TournamentStatus.SETUP && !isLocked && regApproved}
                      onDragStart={(e) => handleDragStart(e, p.id)}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDropParticipantRow(e, p.id)}
                      className={`hover:bg-slate-900/25 transition-colors ${
                        isSelected ? "bg-blue-950/10" : ""
                      } ${draggedPartId === p.id ? "opacity-40" : ""} ${
                        isOrganizer && status === TournamentStatus.SETUP && !isLocked && regApproved ? "cursor-grab active:cursor-grabbing" : ""
                      }`}
                    >
                      {/* Bulk selection checkbox */}
                      {isOrganizer && (
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(p.id)}
                            className="rounded bg-slate-900 border-slate-800 text-blue-600 focus:ring-0 focus:ring-offset-0 cursor-pointer h-3.5 w-3.5"
                          />
                        </td>
                      )}

                      {/* Seed position */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {isOrganizer && status === TournamentStatus.SETUP && !isLocked && regApproved ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-500 cursor-grab select-none font-bold text-base" title="Drag to reorder seeds">
                                ⋮⋮
                              </span>
                              <SmartNumberInput
                                min={1}
                                value={p.seed || ''}
                                onChange={(val) => handleEditSeedManual(p.id, val === "" ? 1 : val)}
                                defaultValue={1}
                                className="w-14 px-2 py-0.5 rounded border border-slate-800 bg-slate-900 font-mono text-center text-slate-100 text-[11px] font-bold focus:border-blue-600 outline-none"
                                title="Click to edit seed number"
                              />
                            </div>
                          ) : (
                            <span className="font-mono font-black text-blue-400 bg-blue-950/25 px-2 py-0.5 rounded border border-blue-900/40 text-[11px]">
                              Seed {p.seed !== undefined ? p.seed : '—'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Competitor Name */}
                      <td className="py-3 px-4 text-slate-200">
                        <div className="flex flex-col">
                          {onViewProfile ? (
                            <a
                              href={`/${tournament.type === "Team" ? "teams" : "players"}/${
                                tournament.type === "Team"
                                  ? p.id
                                  : (p.username || p.playerProfileId || p.userId || p.name)
                              }`}
                              onClick={(e) => {
                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                  e.preventDefault();
                                  const targetId = tournament.type === "Team"
                                    ? p.id
                                    : (p.username || p.playerProfileId || p.userId || p.name);
                                  onViewProfile(targetId, tournament.type === "Team" ? "team" : "player", p.name);
                                }
                              }}
                              className="hover:underline hover:text-blue-400 font-bold text-slate-200 text-left focus:outline-none cursor-pointer"
                            >
                              {p.name}
                            </a>
                          ) : (
                            <span className="font-bold">{p.name}</span>
                          )}
                          
                          {/* Organizer only extra details */}
                          {isOrganizer && (
                            <div className="text-[10px] text-slate-400 font-mono font-normal space-y-0.5 mt-1">
                              {(p.username || p.id) && <p>Username / User ID: <span className="text-blue-400 font-semibold">{p.username || p.id}</span></p>}
                              {p.email && <p>Email: <span className="text-slate-300 font-medium">{p.email}</span></p>}
                              {p.mobileNumber && <p>Phone: <span className="text-slate-300 font-medium">{p.mobileNumber}</span></p>}
                              {p.registeredAt && (
                                <p>Registered: <span className="text-slate-400">{new Date(p.registeredAt).toLocaleString()}</span></p>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Optional Team / Organization */}
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {p.teamName || "—"}
                      </td>

                      {/* Registration Status Badge */}
                      <td className="py-3 px-4">
                        {(() => {
                          const rStatus = p.registrationStatus || (p.registrationApproved ? 'Approved' : 'Pending');
                          return (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                              rStatus === 'Approved'
                                ? "bg-emerald-950/50 text-emerald-400 border-emerald-800"
                                : rStatus === 'Pending'
                                ? "bg-amber-950/50 text-amber-400 border-amber-900/40"
                                : "bg-red-950/50 text-red-400 border-red-900/40"
                            }`}>
                              {rStatus}
                            </span>
                          );
                        })()}
                      </td>

                      {/* Check-In Status Toggle */}
                      <td className="py-3 px-4">
                        <button
                          onClick={() => isOrganizer && handleToggleCheckIn(p.id)}
                          disabled={!isOrganizer}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition ${
                            isChecked
                              ? "bg-emerald-950/60 text-emerald-400 border-emerald-800"
                              : "bg-slate-900 text-slate-400 border-slate-800"
                          } ${isOrganizer ? "hover:opacity-80" : "cursor-default"}`}
                          type="button"
                          title={isOrganizer ? "Click to toggle check-in status" : ""}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${isChecked ? "bg-emerald-400" : "bg-slate-500"}`} />
                          <span>{isChecked ? "Checked In" : "Awaiting"}</span>
                        </button>
                      </td>

                      {/* Action Operations */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isOrganizer && (
                            <>
                              {!regApproved && (
                                <button
                                  onClick={() => handleApproveParticipant(p.id)}
                                  className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 rounded text-[10px] font-bold text-white transition cursor-pointer"
                                >
                                  Approve
                                </button>
                              )}
                              
                              {p.registrationStatus !== 'Rejected' && (
                                <button
                                  onClick={() => handleRejectParticipant(p.id)}
                                  className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 rounded text-[10px] font-bold text-white transition cursor-pointer"
                                >
                                  Reject
                                </button>
                              )}

                              {status === TournamentStatus.SETUP && !isLocked && (
                                <button
                                  onClick={() => handleRemoveParticipant(p.id)}
                                  className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-red-400 hover:bg-red-950/20 transition-all inline-flex items-center gap-1 cursor-pointer"
                                  title="Remove Competitor"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="text-[10px] font-bold">Remove</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-16 text-slate-500 text-xs font-sans border-t border-slate-850">
            Roster registry is empty for this filter query. Submit requests or add manual competitors!
          </div>
        )}
      </div>
    </div>
  );
};
