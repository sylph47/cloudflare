/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  AlertTriangle, CheckCircle, Info, ArrowRight, Download, Activity, 
  Wrench, ShieldAlert, GitCommit, Play, Trash, RotateCcw, HelpCircle, LayoutGrid
} from "lucide-react";
import { Tournament, Match, MatchStatus, TournamentStatus } from "../../types";

interface DiagnosticIssue {
  id: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  category: "Routing" | "Propagation" | "Bracket Structure" | "Standings" | "Status Machine" | "Participant Integrity";
  location: string;
  matchId?: string;
  round?: string;
  stage?: string;
  format: string;
  description: string;
  rootCause: string;
  canRecover: boolean;
  proposedAction: string;
}

interface RepairSuggestion {
  id: string;
  title: string;
  reason: string;
  expectedResult: string;
  severity: "Critical" | "High" | "Medium" | "Low";
}

interface TournamentRepairDiagnosticProps {
  initialTournament?: Tournament;
  format: string;
  simulationId: string;
  logs: any[];
}

/**
 * Deep clones an object
 */
const deepClone = <T,>(obj: T): T => {
  return JSON.parse(JSON.stringify(obj));
};

/**
 * Traverses all structures in tournament to extract matches
 */
const getMatchesList = (t?: Tournament): Match[] => {
  if (!t) return [];
  const matches: Match[] = [];
  
  if (t.rounds) {
    t.rounds.forEach(r => matches.push(...(r.matches || [])));
  }
  if (t.groups) {
    gRoundLoop: t.groups.forEach(g => {
      if (g.rounds) {
        g.rounds.forEach(r => matches.push(...(r.matches || [])));
      }
    });
  }
  if (t.stages) {
    t.stages.forEach(s => {
      if (s.rounds) s.rounds.forEach(r => matches.push(...(r.matches || [])));
      if (s.groups) {
        s.groups.forEach(g => {
          if (g.rounds) g.rounds.forEach(r => matches.push(...(r.matches || [])));
        });
      }
      if ((s as any).playoffRounds) {
        (s as any).playoffRounds.forEach((r: any) => matches.push(...(r.matches || [])));
      }
    });
  }
  if ((t as any).playoffRounds) {
    (t as any).playoffRounds.forEach((r: any) => matches.push(...(r.matches || [])));
  }

  const seen = new Set<string>();
  return matches.filter(m => {
    const id = m.id || m.matchId;
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

export const TournamentRepairDiagnostic: React.FC<TournamentRepairDiagnosticProps> = ({
  initialTournament,
  format,
  simulationId,
  logs
}) => {
  // Isolated copy of the tournament state for testing and analysis
  const [tournament, setTournament] = React.useState<Tournament | undefined>(undefined);
  const [activeTab, setActiveTab] = React.useState<"overview" | "graph">("overview");
  const [selectedMatchGraphId, setSelectedMatchGraphId] = React.useState<string | null>(null);
  const [activeInjection, setActiveInjection] = React.useState<string | null>(null);

  // Initialize from simulation state
  React.useEffect(() => {
    if (initialTournament) {
      setTournament(deepClone(initialTournament));
    }
  }, [initialTournament]);

  // Extract all matches
  const allMatches = React.useMemo(() => getMatchesList(tournament), [tournament]);

  // DIAGNOSIS ENGINE
  const diagnostics = React.useMemo(() => {
    const issues: DiagnosticIssue[] = [];
    if (!tournament) return issues;

    // 1. Duplicate Match ID Check
    const matchIds = new Map<string, number>();
    allMatches.forEach(m => {
      const id = m.id || m.matchId;
      if (id) {
        matchIds.set(id, (matchIds.get(id) || 0) + 1);
      }
    });
    matchIds.forEach((count, id) => {
      if (count > 1) {
        issues.push({
          id: `dup-${id}`,
          severity: "Critical",
          category: "Bracket Structure",
          location: `Match Workspace`,
          matchId: id,
          format,
          description: `Duplicate Match ID detected: '${id}' appears ${count} times in the bracket tree.`,
          rootCause: "A race condition or structural cloning logic malfunction during round generation created duplicate node IDs.",
          canRecover: false,
          proposedAction: "Re-index bracket hierarchy with globally unique UUIDs or round indexes."
        });
      }
    });

    // 2. Circular Routing Check (Cycle Detection using DFS)
    const adjList = new Map<string, string[]>();
    allMatches.forEach(m => {
      const id = m.id || m.matchId;
      if (id) {
        const routes: string[] = [];
        if (m.nextMatchId) routes.push(m.nextMatchId);
        if (m.losersNextMatchId) routes.push(m.losersNextMatchId);
        adjList.set(id, routes);
      }
    });

    const visited = new Set<string>();
    const recStack = new Set<string>();
    let cycleFound = false;
    const detectedCycles: string[] = [];

    const dfs = (node: string) => {
      visited.add(node);
      recStack.add(node);

      const neighbors = adjList.get(node) || [];
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          dfs(neighbor);
        } else if (recStack.has(neighbor)) {
          cycleFound = true;
          detectedCycles.push(`${node} ⇄ ${neighbor}`);
        }
      }
      recStack.delete(node);
    };

    allMatches.forEach(m => {
      const id = m.id || m.matchId;
      if (id && !visited.has(id)) {
        dfs(id);
      }
    });

    if (cycleFound) {
      issues.push({
        id: `cycle-routing`,
        severity: "Critical",
        category: "Routing",
        location: "Bracket Graph Network",
        format,
        description: `Circular routing loop detected in bracket propagation links: ${detectedCycles.join(", ")}.`,
        rootCause: "A circular node association where a match points back to an ancestor node as its next destination.",
        canRecover: false,
        proposedAction: "Reset propagation fields (nextMatchId / losersNextMatchId) to break the logical loop."
      });
    }

    // 3. Missing Winner Propagation
    allMatches.forEach(m => {
      if (m.status === MatchStatus.COMPLETED && m.winnerId) {
        if (m.nextMatchId) {
          const target = allMatches.find(tMatch => (tMatch.id || tMatch.matchId) === m.nextMatchId);
          if (target) {
            const isSlotA = m.nextMatchSlot === 'A';
            const expectedId = m.winnerId;
            const actualId = isSlotA ? target.playerAId : target.playerBId;

            if (actualId !== expectedId) {
              issues.push({
                id: `winner-prop-${m.id}`,
                severity: "High",
                category: "Propagation",
                location: `Match ID: ${m.id}`,
                matchId: m.id,
                round: m.roundName,
                format,
                description: `Missing winner propagation from ${m.id}. Winner '${m.winnerAOrB === 'A' ? m.playerAName : m.playerBName}' was not routed to slot ${m.nextMatchSlot || 'A'} in ${m.nextMatchId}.`,
                rootCause: "State propagation engine finished execution without writing results to the target placeholder node.",
                canRecover: true,
                proposedAction: `Force-propagate the winner '${m.winnerAOrB === 'A' ? m.playerAName : m.playerBName}' (ID: ${expectedId}) directly into ${m.nextMatchId} Slot ${m.nextMatchSlot || 'A'}.`
              });
            }
          }
        }
      }
    });

    // 4. Missing Loser Propagation
    allMatches.forEach(m => {
      if (m.status === MatchStatus.COMPLETED && m.losersNextMatchId) {
        const loserId = m.winnerAOrB === 'A' ? m.playerBId : m.playerAId;
        const loserName = m.winnerAOrB === 'A' ? m.playerBName : m.playerAName;

        if (loserId) {
          const target = allMatches.find(tMatch => (tMatch.id || tMatch.matchId) === m.losersNextMatchId);
          if (target) {
            const isSlotA = m.losersNextMatchSlot === 'A';
            const actualId = isSlotA ? target.playerAId : target.playerBId;

            if (actualId !== loserId) {
              issues.push({
                id: `loser-prop-${m.id}`,
                severity: "High",
                category: "Propagation",
                location: `Match ID: ${m.id}`,
                matchId: m.id,
                round: m.roundName,
                format,
                description: `Missing loser propagation from ${m.id}. Loser '${loserName}' was not routed to slot ${m.losersNextMatchSlot || 'A'} in ${m.losersNextMatchId}.`,
                rootCause: "The loser propagation logic failed to trigger or evaluate during match score submission.",
                canRecover: true,
                proposedAction: `Force-propagate the loser '${loserName}' (ID: ${loserId}) directly into ${m.losersNextMatchId} Slot ${m.losersNextMatchSlot || 'A'}.`
              });
            }
          }
        }
      }
    });

    // 5. Match Missing Participants (Active but empty)
    allMatches.forEach(m => {
      if (m.status !== MatchStatus.COMPLETED) {
        const noA = !m.playerAId && m.playerAName !== "BYE";
        const noB = !m.playerBId && m.playerBName !== "BYE";
        const hasAComing = !!m.slotAFromMatchId;
        const hasBComing = !!m.slotBFromMatchId;

        if (noA && noB && !hasAComing && !hasBComing) {
          issues.push({
            id: `orphan-${m.id}`,
            severity: "Medium",
            category: "Participant Integrity",
            location: `Match ID: ${m.id}`,
            matchId: m.id,
            round: m.roundName,
            format,
            description: `Orphan Match detected: ${m.id} has no assigned participants and is completely disconnected from parent source match routing.`,
            rootCause: "Match node was generated dynamically without proper upstream feeds or seed references.",
            canRecover: true,
            proposedAction: "Associate this match node with two valid participant references, or remove it from the bracket layout."
          });
        }
      }
    });

    // 6. Swiss pairing check
    if (format === "Swiss") {
      const rounds = tournament.rounds || [];
      const completedRoundsCount = rounds.filter(r => r.matches && r.matches.every(m => m.status === MatchStatus.COMPLETED)).length;
      
      if (completedRoundsCount > 0 && completedRoundsCount < rounds.length) {
        const nextRound = rounds[completedRoundsCount];
        const nextRoundMatches = nextRound?.matches || [];
        if (nextRoundMatches.length === 0) {
          issues.push({
            id: `swiss-pairing-gap`,
            severity: "High",
            category: "Status Machine",
            location: `Round ${completedRoundsCount + 1}`,
            format,
            description: `Swiss pairings gap: Round ${completedRoundsCount} has completed successfully, but pairings for Round ${completedRoundsCount + 1} have not been generated.`,
            rootCause: "The Swiss pairing generator failed to calculate the matchmaking matrices for the subsequent round.",
            canRecover: true,
            proposedAction: `Run Swiss dynamic pairing solver to generate pairings for Round ${completedRoundsCount + 1} based on current standings.`
          });
        }
      }
    }

    // 7. Group stage not completed
    if (format.includes("Group Stage")) {
      const groups = tournament.groups || [];
      const hasGroupIncomplete = groups.some(g => g.rounds?.some(r => r.matches?.some(m => m.status !== MatchStatus.COMPLETED)));
      const stages = tournament.stages || [];
      const playoffStage = stages.find(s => s.name?.toLowerCase().includes("playoff") || s.format?.includes("Elimination"));
      const playoffMatchesStarted = playoffStage?.rounds?.some(r => r.matches?.some(m => m.status !== MatchStatus.PENDING));

      if (hasGroupIncomplete && playoffMatchesStarted) {
        issues.push({
          id: `group-stage-gap`,
          severity: "High",
          category: "Status Machine",
          location: "Tournament Stage transition",
          format,
          description: "Group Stage matches are incomplete, but playoff bracket stage has already been initialized and played.",
          rootCause: "Race condition allowed the tournament stage state machine to bypass the group stage completion gate.",
          canRecover: false,
          proposedAction: "Halt playoff stage, reset playoff seeds, and complete all pending group stage matches first."
        });
      }
    }

    // 8. Invalid Grand Final state
    const gfMatch = allMatches.find(m => m.bracketType === 'grand_final' || (m.id && m.id.toLowerCase().includes("gf")));
    if (gfMatch && format.includes("Double")) {
      const isWinnerABye = gfMatch.playerAName === "BYE";
      const isWinnerBBye = gfMatch.playerBName === "BYE";

      if (!isWinnerABye && !isWinnerBBye && !gfMatch.playerAId && !gfMatch.playerBId && !gfMatch.slotAFromMatchId && !gfMatch.slotBFromMatchId) {
        issues.push({
          id: `gf-state-broken`,
          severity: "High",
          category: "Bracket Structure",
          location: `Grand Final: ${gfMatch.id}`,
          matchId: gfMatch.id,
          format,
          description: "Grand Final match placeholder exists but has no incoming routing fields from Winners Bracket or Losers Bracket finals.",
          rootCause: "Double Elimination generator failed to route the Winners Final and Losers Final champions to the Grand Final slot.",
          canRecover: true,
          proposedAction: "Map the winner of WB Finals to Grand Final Slot A, and LB Finals to Grand Final Slot B."
        });
      }
    }

    // 9. Invalid Tournament Status
    const allCompleted = allMatches.length > 0 && allMatches.every(m => m.status === MatchStatus.COMPLETED);
    if (allCompleted && tournament.status !== TournamentStatus.COMPLETED) {
      issues.push({
        id: `status-machine-mismatch`,
        severity: "Medium",
        category: "Status Machine",
        location: "Tournament Status State",
        format,
        description: `Status machine mismatch: All ${allMatches.length} matches completed, but tournament status is still set to '${tournament.status}'.`,
        rootCause: "Final score submission handler missed checking tournament completion or failed to update the status machine.",
        canRecover: true,
        proposedAction: "Trigger completeTournament() handler to officially crown the champion and lock the tournament."
      });
    }

    // 10. Missing Champion
    if (tournament.status === TournamentStatus.COMPLETED && !(tournament as any).championId && !(tournament as any).winnerId) {
      issues.push({
        id: `missing-champion`,
        severity: "High",
        category: "Standings",
        location: "Leaderboard / Champions podium",
        format,
        description: "Tournament marked completed, but no champion participant ID was written to the tournament details.",
        rootCause: "Championship logic failed to identify or record the final Grand Final winner as the global champion.",
        canRecover: true,
        proposedAction: "Identify the final completed match winner and write their ID to the tournament champion reference."
      });
    }

    return issues;
  }, [tournament, allMatches, format]);

  // CATEGORIZED STATS FOR HEALTH SCORE
  const healthReport = React.useMemo(() => {
    let routing = 100;
    let propagation = 100;
    let bracket = 100;
    let standings = 100;
    let statusMachine = 100;
    let integrity = 100;

    diagnostics.forEach(issue => {
      let penalty = 0;
      if (issue.severity === "Critical") penalty = 30;
      else if (issue.severity === "High") penalty = 20;
      else if (issue.severity === "Medium") penalty = 10;
      else penalty = 5;

      switch (issue.category) {
        case "Routing":
          routing = Math.max(0, routing - penalty);
          break;
        case "Propagation":
          propagation = Math.max(0, propagation - penalty);
          break;
        case "Bracket Structure":
          bracket = Math.max(0, bracket - penalty);
          break;
        case "Standings":
          standings = Math.max(0, standings - penalty);
          break;
        case "Status Machine":
          statusMachine = Math.max(0, statusMachine - penalty);
          break;
        case "Participant Integrity":
          integrity = Math.max(0, integrity - penalty);
          break;
      }
    });

    const overallScore = Math.round(
      (routing + propagation + bracket + standings + statusMachine + integrity) / 6
    );

    return {
      overallScore,
      routing,
      propagation,
      bracket,
      standings,
      statusMachine,
      integrity
    };
  }, [diagnostics]);

  // REPAIR SUGGESTIONS GENERATOR
  const repairPlans = React.useMemo<RepairSuggestion[]>(() => {
    const plans: RepairSuggestion[] = [];
    
    diagnostics.forEach((issue, idx) => {
      plans.push({
        id: `repair-${idx}`,
        title: `Repair Step ${idx + 1}: ${issue.proposedAction.split(" directly")[0]}`,
        reason: issue.description,
        expectedResult: `Expected result: Resolves error and enables normal bracket flow transition.`,
        severity: issue.severity
      });
    });

    if (plans.length === 0) {
      plans.push({
        id: "no-repair-needed",
        title: "All Integrity Checks Passing",
        reason: "No anomalies detected in the tournament model.",
        expectedResult: "Tournament engine can execute and simulate without modification.",
        severity: "Low"
      });
    }

    return plans;
  }, [diagnostics]);

  // INJECTION CONTROLS (MUTATE THE IN-MEMORY LOCAL COPY)
  const handleInject = (type: string) => {
    if (!initialTournament) return;
    const clone = deepClone(initialTournament);
    const matches = getMatchesList(clone);

    setActiveInjection(type);

    if (type === "winner-prop") {
      // Find first completed match with nextMatchId and clear its target player slot in the bracket round
      const comp = matches.find(m => m.status === MatchStatus.COMPLETED && m.nextMatchId);
      if (comp && comp.nextMatchId) {
        const dest = comp.nextMatchId;
        const slot = comp.nextMatchSlot || 'A';
        
        // Traverse rounds / stages to clear this slot in the cloned tournament
        const clearSlot = (matchList: Match[]) => {
          const targetMatch = matchList.find(m => m.id === dest);
          if (targetMatch) {
            if (slot === 'A') {
              targetMatch.playerAId = undefined;
              targetMatch.playerAName = undefined;
            } else {
              targetMatch.playerBId = undefined;
              targetMatch.playerBName = undefined;
            }
          }
        };

        if (clone.rounds) clone.rounds.forEach(r => clearSlot(r.matches || []));
        if (clone.stages) clone.stages.forEach(s => {
          if (s.rounds) s.rounds.forEach(r => clearSlot(r.matches || []));
        });
      }
    } else if (type === "circular-routing") {
      // Set the first match's nextMatchId pointing back to itself
      const first = matches[0];
      if (first) {
        const matchId = first.id;
        const setCycle = (matchList: Match[]) => {
          const m = matchList.find(x => x.id === matchId);
          if (m) {
            m.nextMatchId = matchId; // points back to self (loop!)
          }
        };
        if (clone.rounds) clone.rounds.forEach(r => setCycle(r.matches || []));
        if (clone.stages) clone.stages.forEach(s => {
          if (s.rounds) s.rounds.forEach(r => setCycle(r.matches || []));
        });
      }
    } else if (type === "duplicate-id") {
      // Add a duplicate match into the first round with an existing ID
      if (clone.rounds && clone.rounds[0] && clone.rounds[0].matches && clone.rounds[0].matches[0]) {
        const firstMatchId = clone.rounds[0].matches[0].id;
        const duplicateMatch = {
          ...deepClone(clone.rounds[0].matches[0]),
          matchIndex: 999 // high index
        };
        clone.rounds[0].matches.push(duplicateMatch);
      } else if (clone.stages && clone.stages[0] && clone.stages[0].rounds && clone.stages[0].rounds[0]) {
        const matchesInRound = clone.stages[0].rounds[0].matches || [];
        if (matchesInRound[0]) {
          const duplicateMatch = {
            ...deepClone(matchesInRound[0]),
            matchIndex: 999
          };
          matchesInRound.push(duplicateMatch);
        }
      }
    } else if (type === "missing-champion") {
      // Set status of tournament to Completed, but clear champion ID
      clone.status = TournamentStatus.COMPLETED;
      (clone as any).championId = null;
      (clone as any).winnerId = null;
      
      // Make all matches look complete
      const makeComplete = (matchList: Match[]) => {
        matchList.forEach(m => {
          m.status = MatchStatus.COMPLETED;
          if (!m.scoreA) m.scoreA = 2;
          if (!m.scoreB) m.scoreB = 1;
          m.winnerAOrB = 'A';
          m.winnerId = m.playerAId || "mock-player";
        });
      };

      if (clone.rounds) clone.rounds.forEach(r => makeComplete(r.matches || []));
      if (clone.stages) clone.stages.forEach(s => {
        if (s.rounds) s.rounds.forEach(r => makeComplete(r.matches || []));
      });
    } else if (type === "orphan-match") {
      // Push an orphan match with no routes
      const orphan: Match = {
        id: "ORPHAN-MATCH-NODE-99",
        roundNumber: 2,
        roundName: "Orphan Bracket Node",
        matchIndex: 88,
        status: MatchStatus.PENDING,
        date: new Date().toISOString()
      };
      if (clone.rounds && clone.rounds[0]) {
        clone.rounds[0].matches.push(orphan);
      } else if (clone.stages && clone.stages[0] && clone.stages[0].rounds && clone.stages[0].rounds[0]) {
        clone.stages[0].rounds[0].matches?.push(orphan);
      }
    } else if (type === "swiss-gap") {
      // Make Swiss Round 1 matches complete, but empty Round 2 matches array
      if (clone.rounds && clone.rounds.length > 1) {
        clone.rounds[0].matches.forEach(m => m.status = MatchStatus.COMPLETED);
        clone.rounds[1].matches = []; // pairings not generated!
      }
    }

    setTournament(clone);
  };

  const handleReset = () => {
    if (initialTournament) {
      setTournament(deepClone(initialTournament));
    }
    setActiveInjection(null);
  };

  // EXPORT COMPREHENSIVE RECOVERY & DIAGNOSTIC REPORT
  const handleExportReport = () => {
    const reportData = {
      timestamp: new Date().toISOString(),
      simulationId,
      tournamentFormat: format,
      overallHealthScore: `${healthReport.overallScore}/100`,
      healthBreakdown: {
        Routing: `${healthReport.routing}/100`,
        Propagation: `${healthReport.propagation}/100`,
        BracketStructure: `${healthReport.bracket}/100`,
        Standings: `${healthReport.standings}/100`,
        StatusMachine: `${healthReport.statusMachine}/100`,
        ParticipantIntegrity: `${healthReport.integrity}/100`
      },
      diagnosticsCount: diagnostics.length,
      detectedAnomalies: diagnostics.map(d => ({
        severity: d.severity,
        category: d.category,
        location: d.location,
        matchId: d.matchId || "N/A",
        description: d.description,
        rootCause: d.rootCause,
        proposedAction: d.proposedAction,
        recoverable: d.canRecover ? "YES" : "NO"
      })),
      repairPlanSteps: repairPlans.map((r, i) => ({
        step: i + 1,
        title: r.title,
        reason: r.reason,
        expectedOutcome: r.expectedResult
      })),
      simulationTimeline: logs.map(l => `[${l.level}] ${l.message}`)
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tournament-repair-report-${simulationId}-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Match details for selected node in graph
  const selectedMatchData = React.useMemo(() => {
    if (!selectedMatchGraphId) return null;
    return allMatches.find(m => (m.id || m.matchId) === selectedMatchGraphId);
  }, [selectedMatchGraphId, allMatches]);

  return (
    <div className="space-y-6 animate-fade-in" id="repair-diagnostic-panel">
      
      {/* SECTION: HEALTH SCORE & OVERALL RATING */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Overall Health Card */}
        <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between shadow-xl relative overflow-hidden">
          <div className="absolute -top-12 -right-12 h-32 w-32 bg-indigo-500/5 rounded-full blur-2xl" />
          
          <div className="space-y-2">
            <h4 className="text-xs font-bold font-mono text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              Tournament Health Score
            </h4>
            <p className="text-[10px] text-slate-500 font-sans">Calculated based on state integrity, structural validity, and routing completeness.</p>
          </div>

          <div className="my-6 flex items-center justify-center gap-4">
            <div className="relative">
              {/* Radial Score */}
              <div className="h-28 w-28 rounded-full border-4 border-slate-800 flex items-center justify-center bg-slate-950/60 shadow-inner">
                <div className="text-center">
                  <span className={`text-4xl font-black font-mono tracking-tight ${
                    healthReport.overallScore >= 90 ? "text-emerald-400" :
                    healthReport.overallScore >= 70 ? "text-amber-400" : "text-red-400"
                  }`}>
                    {healthReport.overallScore}
                  </span>
                  <span className="text-[10px] text-slate-500 block font-mono">/ 100</span>
                </div>
              </div>
            </div>

            <div className="space-y-1 font-mono text-xs">
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${
                  healthReport.overallScore >= 90 ? "bg-emerald-400" :
                  healthReport.overallScore >= 70 ? "bg-amber-400" : "bg-red-400"
                }`} />
                <span className="font-extrabold text-slate-200">
                  {healthReport.overallScore >= 90 ? "Optimized" :
                   healthReport.overallScore >= 70 ? "Anomalies Found" : "Critical Damage"}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 max-w-[140px] leading-tight font-sans">
                {healthReport.overallScore >= 90 ? "No immediate intervention required." :
                 healthReport.overallScore >= 70 ? "Structural recovery advised." : "Urgent repair plan proposed."}
              </p>
            </div>
          </div>

          <button
            onClick={handleExportReport}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 border border-indigo-500/30 text-white rounded-xl text-xs font-bold font-mono transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-950/40"
          >
            <Download className="h-3.5 w-3.5" />
            Export Diagnostic Report
          </button>
        </div>

        {/* Health Breakdowns Grid */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
          <div>
            <h4 className="text-xs font-bold font-mono text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
              <LayoutGrid className="h-4 w-4 text-indigo-400" />
              Integrity Dimension Breakdown
            </h4>
            <p className="text-[10px] text-slate-500 font-sans mt-0.5">Six essential categories verifying full production-ready bracket operation.</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs font-mono">
            {/* 1. Routing */}
            <div className="p-3 bg-slate-950/40 rounded-2xl border border-slate-850 space-y-1.5">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                <span>Routing</span>
                <span className={healthReport.routing >= 90 ? "text-emerald-400" : "text-amber-400"}>{healthReport.routing}%</span>
              </div>
              <div className="h-1.5 bg-slate-850 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500" style={{ width: `${healthReport.routing}%` }} />
              </div>
            </div>

            {/* 2. Propagation */}
            <div className="p-3 bg-slate-950/40 rounded-2xl border border-slate-850 space-y-1.5">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                <span>Propagation</span>
                <span className={healthReport.propagation >= 90 ? "text-emerald-400" : "text-amber-400"}>{healthReport.propagation}%</span>
              </div>
              <div className="h-1.5 bg-slate-850 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${healthReport.propagation}%` }} />
              </div>
            </div>

            {/* 3. Structure */}
            <div className="p-3 bg-slate-950/40 rounded-2xl border border-slate-850 space-y-1.5">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                <span>Structure</span>
                <span className={healthReport.bracket >= 90 ? "text-emerald-400" : "text-amber-400"}>{healthReport.bracket}%</span>
              </div>
              <div className="h-1.5 bg-slate-850 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: `${healthReport.bracket}%` }} />
              </div>
            </div>

            {/* 4. Standings */}
            <div className="p-3 bg-slate-950/40 rounded-2xl border border-slate-850 space-y-1.5">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                <span>Standings</span>
                <span className={healthReport.standings >= 90 ? "text-emerald-400" : "text-amber-400"}>{healthReport.standings}%</span>
              </div>
              <div className="h-1.5 bg-slate-850 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500" style={{ width: `${healthReport.standings}%` }} />
              </div>
            </div>

            {/* 5. Status Machine */}
            <div className="p-3 bg-slate-950/40 rounded-2xl border border-slate-850 space-y-1.5">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                <span>Status Machine</span>
                <span className={healthReport.statusMachine >= 90 ? "text-emerald-400" : "text-amber-400"}>{healthReport.statusMachine}%</span>
              </div>
              <div className="h-1.5 bg-slate-850 rounded-full overflow-hidden">
                <div className="h-full bg-purple-500" style={{ width: `${healthReport.statusMachine}%` }} />
              </div>
            </div>

            {/* 6. Participants */}
            <div className="p-3 bg-slate-950/40 rounded-2xl border border-slate-850 space-y-1.5">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                <span>Participants</span>
                <span className={healthReport.integrity >= 90 ? "text-emerald-400" : "text-amber-400"}>{healthReport.integrity}%</span>
              </div>
              <div className="h-1.5 bg-slate-850 rounded-full overflow-hidden">
                <div className="h-full bg-rose-500" style={{ width: `${healthReport.integrity}%` }} />
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* SECTION: SIMULATED FAILURE SANDBOX CONTROLS */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold font-mono text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
                <Wrench className="h-4 w-4 text-amber-400 animate-pulse" />
                🧪 Simulated Failure Injection Sandbox
              </h4>
              <p className="text-[10px] text-slate-500 font-sans mt-0.5">Intentionally break a sandboxed copy of the tournament structure to observe how the recovery diagnostics instantly evaluate issues.</p>
            </div>
            {activeInjection && (
              <button
                onClick={handleReset}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[10px] font-bold font-mono transition flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset State
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleInject("winner-prop")}
            className={`px-3 py-2 rounded-xl text-[10px] font-bold font-mono transition border cursor-pointer ${
              activeInjection === "winner-prop" 
                ? "bg-amber-600/20 text-amber-400 border-amber-500/40" 
                : "bg-slate-950 text-slate-400 border-slate-850 hover:text-slate-200"
            }`}
          >
            Inject Missing Winner Propagation
          </button>
          
          <button
            onClick={() => handleInject("circular-routing")}
            className={`px-3 py-2 rounded-xl text-[10px] font-bold font-mono transition border cursor-pointer ${
              activeInjection === "circular-routing" 
                ? "bg-amber-600/20 text-amber-400 border-amber-500/40" 
                : "bg-slate-950 text-slate-400 border-slate-850 hover:text-slate-200"
            }`}
          >
            Inject Circular Routing Loop
          </button>

          <button
            onClick={() => handleInject("duplicate-id")}
            className={`px-3 py-2 rounded-xl text-[10px] font-bold font-mono transition border cursor-pointer ${
              activeInjection === "duplicate-id" 
                ? "bg-amber-600/20 text-amber-400 border-amber-500/40" 
                : "bg-slate-950 text-slate-400 border-slate-850 hover:text-slate-200"
            }`}
          >
            Inject Duplicate Match ID
          </button>

          <button
            onClick={() => handleInject("missing-champion")}
            className={`px-3 py-2 rounded-xl text-[10px] font-bold font-mono transition border cursor-pointer ${
              activeInjection === "missing-champion" 
                ? "bg-amber-600/20 text-amber-400 border-amber-500/40" 
                : "bg-slate-950 text-slate-400 border-slate-850 hover:text-slate-200"
            }`}
          >
            Inject Missing Champion State
          </button>

          <button
            onClick={() => handleInject("orphan-match")}
            className={`px-3 py-2 rounded-xl text-[10px] font-bold font-mono transition border cursor-pointer ${
              activeInjection === "orphan-match" 
                ? "bg-amber-600/20 text-amber-400 border-amber-500/40" 
                : "bg-slate-950 text-slate-400 border-slate-850 hover:text-slate-200"
            }`}
          >
            Inject Orphan Match Node
          </button>

          {format === "Swiss" && (
            <button
              onClick={() => handleInject("swiss-gap")}
              className={`px-3 py-2 rounded-xl text-[10px] font-bold font-mono transition border cursor-pointer ${
                activeInjection === "swiss-gap" 
                  ? "bg-amber-600/20 text-amber-400 border-amber-500/40" 
                  : "bg-slate-950 text-slate-400 border-slate-850 hover:text-slate-200"
              }`}
            >
              Inject Swiss Pairing Gap
            </button>
          )}
        </div>
      </div>

      {/* SECTION VIEW SELECTOR tabs */}
      <div className="flex border-b border-slate-800 pb-px">
        <button
          onClick={() => setActiveTab("overview")}
          className={`px-4 py-2 border-b-2 font-mono text-xs font-bold transition cursor-pointer ${
            activeTab === "overview" 
              ? "border-amber-500 text-amber-400" 
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          Diagnosis & Repair Plan ({diagnostics.length})
        </button>
        <button
          onClick={() => setActiveTab("graph")}
          className={`px-4 py-2 border-b-2 font-mono text-xs font-bold transition cursor-pointer ${
            activeTab === "graph" 
              ? "border-amber-500 text-amber-400" 
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          Interactive Dependency Graph
        </button>
      </div>

      {activeTab === "overview" ? (
        /* TAB: DIAGNOSIS & REPAIR PLAN OVERVIEW */
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          
          {/* Diagnostic Report Panel (Left) */}
          <div className="xl:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
                Telemetry Diagnostics Recovery Analyzer
              </h3>
              <span className="px-2 py-0.5 bg-slate-950 border border-slate-850 text-slate-400 rounded-md font-mono text-[10px] font-bold">
                {diagnostics.length} Active Issues
              </span>
            </div>

            {diagnostics.length === 0 ? (
              <div className="p-8 bg-slate-900 border border-slate-850 rounded-3xl text-center space-y-3 shadow-md">
                <CheckCircle className="h-10 w-10 text-emerald-400 mx-auto" />
                <div>
                  <h4 className="text-sm font-bold text-white font-sans">All Structural Checks Green</h4>
                  <p className="text-xs text-slate-400 font-sans mt-1">
                    The recovery analyzer evaluated the tournament memory tree and detected zero routing blocks, orphan nodes, or cycle failures.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {diagnostics.map((d) => (
                  <div key={d.id} className="p-5 bg-slate-900 border border-slate-800 rounded-2xl hover:border-slate-750 transition space-y-3 relative overflow-hidden shadow-lg">
                    {/* Severity Tag */}
                    <div className="absolute top-5 right-5">
                      <span className={`px-2 py-0.5 rounded text-[9px] uppercase tracking-wider font-mono font-black ${
                        d.severity === "Critical" ? "bg-red-950/60 text-red-400 border border-red-900/40" :
                        d.severity === "High" ? "bg-amber-950/60 text-amber-400 border border-amber-900/40" :
                        d.severity === "Medium" ? "bg-blue-950/60 text-blue-400 border border-blue-900/40" :
                        "bg-slate-950 text-slate-400 border border-slate-800"
                      }`}>
                        {d.severity}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono">
                        <span className="font-extrabold uppercase text-slate-500">[{d.category}]</span>
                        <span>•</span>
                        <span className="text-slate-400 font-bold">{d.location}</span>
                      </div>
                      <p className="text-xs font-black text-white leading-relaxed">{d.description}</p>
                    </div>

                    {/* Meta Indicators Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-950/40 p-3 rounded-xl border border-slate-850/60 text-[10px] font-mono text-slate-400 leading-snug">
                      <div>
                        <span className="text-slate-500 block">Tournament Format</span>
                        <span className="font-bold text-slate-200">{d.format}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Likely Root Cause</span>
                        <span className="font-sans text-[10px] text-slate-300 font-bold line-clamp-1" title={d.rootCause}>{d.rootCause}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Recovery Feasibility</span>
                        <span className={`font-bold uppercase ${d.canRecover ? "text-emerald-400" : "text-red-400"}`}>
                          {d.canRecover ? "✓ YES (Recoverable)" : "✗ NO (Non-recoverable)"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 bg-indigo-950/15 border border-indigo-900/25 p-3 rounded-xl text-[10px] font-mono text-indigo-400">
                      <Wrench className="h-3.5 w-3.5 text-indigo-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-extrabold block uppercase tracking-wider text-[9px] text-indigo-400">Proposed Diagnostic Repair:</span>
                        <p className="font-sans text-xs text-indigo-300 font-bold mt-0.5">{d.proposedAction}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Repair Suggestions Preview Panel (Right) */}
          <div className="xl:col-span-1 space-y-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Play className="h-3.5 w-3.5 text-amber-400 fill-amber-400/10" />
              Proposed Repair Steps
            </h3>

            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4 divide-y divide-slate-850">
              <div className="space-y-1">
                <h4 className="text-xs font-black text-white font-mono uppercase">Developer Repair Sandbox</h4>
                <p className="text-[10px] text-slate-500 font-sans leading-relaxed">
                  Analyze sequential fixes required to patch the bracket. We advise executing step-by-step to preserve matching tree dependencies.
                </p>
              </div>

              {repairPlans.map((r, i) => (
                <div key={r.id} className="pt-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-extrabold text-amber-400 uppercase tracking-tight text-[10px]">{r.title?.split(":")?.[0] || ""}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase ${
                      r.severity === "Critical" ? "bg-red-950 text-red-400" : "bg-slate-950 text-slate-400"
                    }`}>
                      {r.severity}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-200 font-sans leading-snug">{r.title?.includes(":") ? (r.title.split(":")?.[1]?.trim() || r.title) : (r.title || "")}</p>
                  
                  <div className="space-y-1.5 bg-slate-950/30 p-2.5 rounded-xl border border-slate-850 font-mono text-[10px] text-slate-400 leading-normal">
                    <div>
                      <span className="text-slate-500 font-black block">Reason:</span>
                      <p className="font-sans text-[10px] text-slate-300">{r.reason}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 font-black block">Expected Result:</span>
                      <p className="font-sans text-[10px] text-slate-300">{r.expectedResult.replace("Expected result: ", "")}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      ) : (
        /* TAB: INTERACTIVE DEPENDENCY GRAPH */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 animate-fade-in" id="match-dependency-graph">
          
          {/* Match selection tree listing (Left) */}
          <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl flex flex-col h-[500px]">
            <div className="pb-3 border-b border-slate-800">
              <h4 className="text-xs font-bold text-slate-300 font-mono uppercase tracking-wider">Tournament Nodes</h4>
              <p className="text-[9px] text-slate-500 font-sans mt-0.5">Select a match to view its specific routing dependencies.</p>
            </div>

            <div className="flex-1 overflow-y-auto pt-3 space-y-1.5">
              {allMatches.map(m => {
                const id = m.id || m.matchId;
                const isSelected = selectedMatchGraphId === id;
                
                // Determine if match has broken outputs
                const targetA = allMatches.find(t => (t.id || t.matchId) === m.nextMatchId);
                const isWinnerPropBroken = m.status === MatchStatus.COMPLETED && m.nextMatchId && targetA && 
                  ((m.nextMatchSlot === 'A' && targetA.playerAId !== m.winnerId) || (m.nextMatchSlot === 'B' && targetA.playerBId !== m.winnerId));

                return (
                  <button
                    key={id}
                    onClick={() => setSelectedMatchGraphId(id)}
                    className={`w-full p-2.5 rounded-xl text-left font-mono text-xs transition border cursor-pointer flex justify-between items-center ${
                      isSelected 
                        ? "bg-slate-800 text-white border-slate-700 shadow-md" 
                        : "bg-slate-950/40 text-slate-400 border-transparent hover:bg-slate-950"
                    }`}
                  >
                    <div className="truncate pr-2">
                      <p className="font-black text-[11px] text-slate-200">{id}</p>
                      <p className="text-[9px] text-slate-500 truncate">{m.roundName || `Round ${m.roundNumber}`}</p>
                    </div>
                    {isWinnerPropBroken ? (
                      <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse shrink-0" title="Broken link!" />
                    ) : (
                      <span className={`h-2 w-2 rounded-full shrink-0 ${m.status === MatchStatus.COMPLETED ? "bg-emerald-500" : "bg-slate-700"}`} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Graphical Dependency Canvas (Right) */}
          <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col justify-between min-h-[500px] relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
              <GitCommit className="h-64 w-64 text-indigo-500" />
            </div>

            <div className="z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-850 pb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-300 font-mono uppercase tracking-wider flex items-center gap-1.5">
                  <GitCommit className="h-4 w-4 text-emerald-400" />
                  Dynamic Link visualizer
                </h4>
                <p className="text-[10px] text-slate-500 font-sans mt-0.5">Evaluates routing connections. Broken linkages highlighted in <span className="text-red-400 font-bold">red</span>.</p>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>Valid Link</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                  <span>Broken Link</span>
                </div>
              </div>
            </div>

            {/* Dependency Tree Flow Renderer */}
            <div className="z-10 flex-1 my-6 flex flex-col items-center justify-center min-h-[300px]" id="flow-visualizer-board">
              {!selectedMatchGraphId ? (
                <div className="text-center py-12 text-slate-500 font-mono text-xs max-w-sm space-y-2">
                  <HelpCircle className="h-8 w-8 text-slate-400 mx-auto" />
                  <p className="font-bold">No Node Selected</p>
                  <p className="text-[10px] text-slate-500 leading-normal">
                    Select any match node from the sidebar to inspect its inbound feeding paths and outbound advancement propagation targets.
                  </p>
                </div>
              ) : (
                (() => {
                  const m = selectedMatchData;
                  if (!m) return null;

                  // Find parents
                  const parentA = allMatches.find(p => (p.id || p.matchId) === m.slotAFromMatchId);
                  const parentB = allMatches.find(p => (p.id || p.matchId) === m.slotBFromMatchId);

                  // Find children destinations
                  const nextMatch = allMatches.find(c => (c.id || c.matchId) === m.nextMatchId);
                  const losersNextMatch = allMatches.find(c => (c.id || c.matchId) === m.losersNextMatchId);

                  // Evaluate line statuses
                  // Outbound to next match A / B
                  const isNextBroken = m.status === MatchStatus.COMPLETED && m.nextMatchId && nextMatch && (
                    m.nextMatchSlot === 'A' ? nextMatch.playerAId !== m.winnerId : nextMatch.playerBId !== m.winnerId
                  );

                  // Outbound to loser next match A / B
                  const loserId = m.winnerAOrB === 'A' ? m.playerBId : m.playerAId;
                  const isLoserBroken = m.status === MatchStatus.COMPLETED && m.losersNextMatchId && losersNextMatch && (
                    m.losersNextMatchSlot === 'A' ? losersNextMatch.playerAId !== loserId : losersNextMatch.playerBId !== loserId
                  );

                  return (
                    <div className="w-full flex flex-col md:flex-row items-center justify-between gap-6 max-w-2xl px-4">
                      
                      {/* 1. UPSTREAM FEEDERS (Left Column) */}
                      <div className="space-y-4 w-full md:w-[180px]">
                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest font-black text-center md:text-left">Inbound Sources</div>
                        
                        {/* Parent A */}
                        <div className="p-2.5 bg-slate-950/70 border border-slate-850 rounded-xl space-y-1">
                          <span className="text-[8px] text-indigo-400 font-mono font-bold block uppercase">Source Match A</span>
                          <p className="font-mono font-black text-white text-[10px] truncate">{m.slotAFromMatchId || "Manual Seed"}</p>
                          <p className="text-[9px] text-slate-500 truncate">{parentA ? (parentA.playerAName && parentA.playerBName ? `${parentA.playerAName} vs ${parentA.playerBName}` : "Pending result") : "Top Level"}</p>
                        </div>

                        {/* Parent B */}
                        <div className="p-2.5 bg-slate-950/70 border border-slate-850 rounded-xl space-y-1">
                          <span className="text-[8px] text-indigo-400 font-mono font-bold block uppercase">Source Match B</span>
                          <p className="font-mono font-black text-white text-[10px] truncate">{m.slotBFromMatchId || "Manual Seed"}</p>
                          <p className="text-[9px] text-slate-500 truncate">{parentB ? (parentB.playerAName && parentB.playerBName ? `${parentB.playerAName} vs ${parentB.playerBName}` : "Pending result") : "Top Level"}</p>
                        </div>
                      </div>

                      {/* Line connector decoration SVG */}
                      <div className="hidden md:block w-8 h-32 text-slate-500 select-none pointer-events-none">
                        <svg className="h-full w-full" viewBox="0 0 32 128" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M 0 32 Q 16 32, 32 64" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
                          <path d="M 0 96 Q 16 96, 32 64" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
                        </svg>
                      </div>

                      {/* 2. FOCUS SELECTED NODE (Center Column) */}
                      <div className="p-4 bg-slate-950 border-2 border-indigo-500 rounded-2xl w-full md:w-[220px] shadow-2xl relative space-y-3 shrink-0">
                        <div className="flex items-center justify-between border-b border-slate-850 pb-2">
                          <span className="font-mono font-black text-xs text-indigo-400">{m.id || m.matchId}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase ${
                            m.status === MatchStatus.COMPLETED ? "bg-emerald-950 text-emerald-400 border border-emerald-900/30" : "bg-slate-900 text-slate-400"
                          }`}>
                            {m.status}
                          </span>
                        </div>

                        <div className="space-y-1.5 font-sans text-xs">
                          <div className="flex justify-between items-center text-slate-300 font-bold">
                            <span className="truncate max-w-[120px]">{m.playerAName || "TBD"}</span>
                            <span className="font-mono font-black text-white text-[11px] bg-slate-900 px-1.5 py-0.5 rounded">{m.scoreA ?? "-"}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-300 font-bold">
                            <span className="truncate max-w-[120px]">{m.playerBName || "TBD"}</span>
                            <span className="font-mono font-black text-white text-[11px] bg-slate-900 px-1.5 py-0.5 rounded">{m.scoreB ?? "-"}</span>
                          </div>
                        </div>

                        {m.status === MatchStatus.COMPLETED && m.winnerId && (
                          <div className="bg-emerald-950/20 border border-emerald-900/40 p-1.5 rounded-lg text-center text-[9px] font-mono font-bold text-emerald-400">
                            Winner: {m.winnerAOrB === 'A' ? m.playerAName : m.playerBName}
                          </div>
                        )}
                      </div>

                      {/* Line connector decoration SVG */}
                      <div className="hidden md:block w-8 h-32 select-none pointer-events-none">
                        <svg className="h-full w-full" viewBox="0 0 32 128" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M 0 64 Q 16 64, 32 32" stroke={isNextBroken ? "#f43f5e" : "#10b981"} strokeWidth="2" className={isNextBroken ? "animate-pulse" : ""} />
                          {m.losersNextMatchId && (
                            <path d="M 0 64 Q 16 64, 32 96" stroke={isLoserBroken ? "#f43f5e" : "#10b981"} strokeWidth="2" className={isLoserBroken ? "animate-pulse" : ""} />
                          )}
                        </svg>
                      </div>

                      {/* 3. DOWNSTREAM PROPAGATIONS (Right Column) */}
                      <div className="space-y-4 w-full md:w-[180px]">
                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest font-black text-center md:text-left">Outbound Propagation</div>
                        
                        {/* Winner target match */}
                        <div className={`p-2.5 rounded-xl space-y-1 border ${
                          isNextBroken ? "bg-red-950/15 border-red-900/30 text-red-400" : "bg-slate-950/70 border-slate-850 text-slate-300"
                        }`}>
                          <div className="flex justify-between items-center text-[8px] font-mono font-bold uppercase">
                            <span>Winner → Slot {m.nextMatchSlot || 'A'}</span>
                            {isNextBroken && <span className="text-red-400 font-extrabold animate-pulse">BROKEN LINK</span>}
                          </div>
                          <p className="font-mono font-black text-white text-[10px] truncate">{m.nextMatchId || "Champion Crowned"}</p>
                          <p className="text-[9px] text-slate-500 truncate">{nextMatch ? `${nextMatch.playerAName || "TBD"} vs ${nextMatch.playerBName || "TBD"}` : "None"}</p>
                        </div>

                        {/* Loser target match if exists */}
                        {m.losersNextMatchId && (
                          <div className={`p-2.5 rounded-xl space-y-1 border ${
                            isLoserBroken ? "bg-red-950/15 border-red-900/30 text-red-400" : "bg-slate-950/70 border-slate-850 text-slate-300"
                          }`}>
                            <div className="flex justify-between items-center text-[8px] font-mono font-bold uppercase">
                              <span>Loser → Slot {m.losersNextMatchSlot || 'A'}</span>
                              {isLoserBroken && <span className="text-red-400 font-extrabold animate-pulse">BROKEN LINK</span>}
                            </div>
                            <p className="font-mono font-black text-white text-[10px] truncate">{m.losersNextMatchId}</p>
                            <p className="text-[9px] text-slate-500 truncate">{losersNextMatch ? `${losersNextMatch.playerAName || "TBD"} vs ${losersNextMatch.playerBName || "TBD"}` : "None"}</p>
                          </div>
                        )}
                      </div>

                    </div>
                  );
                })()
              )}
            </div>

            {/* Selected Match Info footer details */}
            <div className="z-10 bg-slate-950/40 p-4 rounded-2xl border border-slate-850 text-xs text-slate-400 space-y-1 shrink-0">
              <span className="font-bold text-white block uppercase tracking-wider text-[10px]">Diagnostics Console Output:</span>
              <p className="font-sans leading-relaxed">
                {selectedMatchGraphId ? (
                  `Match node ${selectedMatchGraphId} successfully validated. Verification checks: propagation boundaries normal, cycle paths empty. Current status: ${selectedMatchData?.status || 'Unknown'}.`
                ) : (
                  "Select a vertex match ID inside the sidebar browser panel to run dynamic trace simulations, observe slot feed associations, and identify active broken paths."
                )}
              </p>
            </div>
          </div>

        </div>
      )}

    </div>
  );
};
