/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface OfficialEvidence {
  id: string;
  matchId: string;
  fileName: string;
  fileType: string; // "image/png" | "image/jpeg" | "application/pdf" | "text/plain"
  fileSize: number; // in bytes
  url: string; // mock url
  timestamp: string;
}

export interface IncidentReport {
  id: string;
  matchId: string;
  tournamentId: string;
  type: 'CONDUCT' | 'TECHNICAL' | 'RULE_DISPUTE' | 'OTHER';
  description: string;
  timestamp: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  evidenceId?: string;
  status: 'PENDING' | 'RESOLVED';
  resolvedBy?: string;
  resolutionNotes?: string;
}

import { isShowcaseModeActive } from "../demo/showcaseManager";

const STORAGE_KEY_EVIDENCE = "bc_official_evidence";
const STORAGE_KEY_INCIDENTS = "bc_official_incidents";

export const clearDemoIncidentsAndEvidence = (): void => {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY_EVIDENCE);
    localStorage.removeItem(STORAGE_KEY_INCIDENTS);
  } catch (e) {
    console.warn("Error clearing demo incidents cache", e);
  }
};

export const getEvidenceForMatch = (
  matchId: string,
  options?: { isShowcase?: boolean; currentUser?: any; tournament?: any }
): OfficialEvidence[] => {
  if (typeof window === "undefined") return [];
  const isShowcase = options?.isShowcase ?? isShowcaseModeActive(options?.currentUser, options?.tournament);
  try {
    const data = localStorage.getItem(STORAGE_KEY_EVIDENCE);
    if (!data) {
      return isShowcase ? getDemoEvidence(matchId) : [];
    }
    const all: OfficialEvidence[] = JSON.parse(data);
    return all.filter(e => e.matchId === matchId);
  } catch (e) {
    console.error("Error reading evidence from storage", e);
    return [];
  }
};

export const addEvidenceRecord = (matchId: string, fileName: string, fileType: string, fileSize: number, url: string): OfficialEvidence => {
  const newRecord: OfficialEvidence = {
    id: `ev-${Math.random().toString(36).substr(2, 9)}`,
    matchId,
    fileName,
    fileType,
    fileSize,
    url,
    timestamp: new Date().toISOString()
  };

  if (typeof window !== "undefined") {
    try {
      const data = localStorage.getItem(STORAGE_KEY_EVIDENCE);
      const all: OfficialEvidence[] = data ? JSON.parse(data) : [];
      all.push(newRecord);
      localStorage.setItem(STORAGE_KEY_EVIDENCE, JSON.stringify(all));
    } catch (e) {
      console.error("Error writing evidence to storage", e);
    }
  }

  return newRecord;
};

export const deleteEvidenceRecord = (id: string): void => {
  if (typeof window === "undefined") return;
  try {
    const data = localStorage.getItem(STORAGE_KEY_EVIDENCE);
    const all: OfficialEvidence[] = data ? JSON.parse(data) : [];
    const updated = all.filter(e => e.id !== id);
    localStorage.setItem(STORAGE_KEY_EVIDENCE, JSON.stringify(updated));
  } catch (e) {
    console.error("Error deleting evidence record", e);
  }
};

export const getIncidentReports = (
  matchId?: string,
  options?: { isShowcase?: boolean; currentUser?: any; tournament?: any }
): IncidentReport[] => {
  if (typeof window === "undefined") return [];
  const isShowcase = options?.isShowcase ?? isShowcaseModeActive(options?.currentUser, options?.tournament);
  try {
    const data = localStorage.getItem(STORAGE_KEY_INCIDENTS);
    if (!data) {
      if (!isShowcase) return [];
      const demo = getDemoIncidents();
      return matchId ? demo.filter(i => i.matchId === matchId) : demo;
    }
    const all: IncidentReport[] = JSON.parse(data);
    return matchId ? all.filter(i => i.matchId === matchId) : all;
  } catch (e) {
    console.error("Error reading incidents from storage", e);
    return [];
  }
};

export const addIncidentReport = (
  matchId: string,
  tournamentId: string,
  type: IncidentReport['type'],
  description: string,
  priority: IncidentReport['priority'],
  evidenceId?: string
): IncidentReport => {
  const newReport: IncidentReport = {
    id: `inc-${Math.random().toString(36).substr(2, 9)}`,
    matchId,
    tournamentId,
    type,
    description,
    timestamp: new Date().toISOString(),
    priority,
    evidenceId,
    status: 'PENDING'
  };

  if (typeof window !== "undefined") {
    try {
      const data = localStorage.getItem(STORAGE_KEY_INCIDENTS);
      const all: IncidentReport[] = data ? JSON.parse(data) : [];
      all.push(newReport);
      localStorage.setItem(STORAGE_KEY_INCIDENTS, JSON.stringify(all));
    } catch (e) {
      console.error("Error writing incident to storage", e);
    }
  }

  return newReport;
};

export const resolveIncidentReport = (id: string, notes: string, resolvedBy: string = "Organizer"): void => {
  if (typeof window === "undefined") return;
  try {
    const data = localStorage.getItem(STORAGE_KEY_INCIDENTS);
    const all: IncidentReport[] = data ? JSON.parse(data) : getDemoIncidents();
    const updated = all.map(inc => {
      if (inc.id === id) {
        return {
          ...inc,
          status: 'RESOLVED' as const,
          resolutionNotes: notes,
          resolvedBy
        };
      }
      return inc;
    });
    localStorage.setItem(STORAGE_KEY_INCIDENTS, JSON.stringify(updated));
  } catch (e) {
    console.error("Error resolving incident", e);
  }
};

// Seed initial demo data for the Match Official Showcase
function getDemoEvidence(matchId: string): OfficialEvidence[] {
  return [
    {
      id: "ev-demo-1",
      matchId: "M-101",
      fileName: "screen_ping_discrepancy.png",
      fileType: "image/png",
      fileSize: 450 * 1024,
      url: "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=800&auto=format&fit=crop&q=60",
      timestamp: new Date(Date.now() - 300000).toISOString()
    },
    {
      id: "ev-demo-2",
      matchId: "M-101",
      fileName: "rulebook_section_4_2.pdf",
      fileType: "application/pdf",
      fileSize: 1.2 * 1024 * 1024,
      url: "#",
      timestamp: new Date(Date.now() - 600000).toISOString()
    }
  ].filter(e => e.matchId === matchId);
}

function getDemoIncidents(): IncidentReport[] {
  return [
    {
      id: "inc-demo-1",
      matchId: "M-101",
      tournamentId: "T-1",
      type: "CONDUCT",
      description: "Player B displayed highly unsportsmanlike behavior in public lobby text chat after Set 1.",
      timestamp: new Date(Date.now() - 600000).toISOString(),
      priority: "HIGH",
      evidenceId: "ev-demo-1",
      status: "PENDING"
    },
    {
      id: "inc-demo-2",
      matchId: "M-102",
      tournamentId: "T-1",
      type: "TECHNICAL",
      description: "Court 3 gaming setup experienced power fluctuations leading to a mid-set disconnect. System has been rebooted.",
      timestamp: new Date(Date.now() - 1200000).toISOString(),
      priority: "NORMAL",
      status: "RESOLVED",
      resolvedBy: "Tournament Director",
      resolutionNotes: "System reset completed. Verified stable power. Match is cleared to resume."
    }
  ];
}
