/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DisputeStatus = 'OPEN' | 'UNDER_REVIEW' | 'AWAITING_EVIDENCE' | 'RESOLVED' | 'REJECTED' | 'CLOSED';
export type DisputePriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
export type DisputePolicy = 'NEXT_ROUND' | '15_MIN' | '30_MIN' | '1_HOUR' | 'MANUAL';

export type DisputeCategory = 'RULE_VIOLATION' | 'CHEATING_SUSPICION' | 'TECHNICAL_ISSUE' | 'EQUIPMENT_ISSUE';
export type DisputeOutcome = 'RESULT_CONFIRMED' | 'RESULT_OVERTURNED' | 'REPLAY_REQUIRED' | 'ADMIN_DECISION' | 'DISQUALIFICATION';
export type DisputeCreatorRole = 'PLAYER' | 'TEAM_CAPTAIN' | 'TEAM_MANAGER' | 'MATCH_OFFICIAL';

export interface DisputeTimelineEvent {
  id: string;
  timestamp: string;
  type: 'CREATED' | 'STATUS_CHANGE' | 'EVIDENCE_ADDED' | 'NOTE_ADDED' | 'RESOLUTION' | 'REOPENED';
  title: string;
  description: string;
  author: string;
  payload?: any;
}

export interface DisputeCase {
  id: string;
  tournamentId: string;
  matchId: string;
  reportedBy: string; // Reporter's name
  reportedById?: string; // Reporter's user ID
  assignedOfficialName?: string; // Assigned referee or "None"
  priority: DisputePriority;
  status: DisputeStatus;
  createdAt: string;
  incidentSummary: string;
  evidenceIds: string[]; // References to OfficialEvidence items
  timeline: DisputeTimelineEvent[];
  resolutionNotes?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  locked?: boolean; // Hard manual lock override or auto locked
  policyApplied?: DisputePolicy;
  category?: DisputeCategory;
  outcome?: DisputeOutcome;
  creatorRole?: DisputeCreatorRole;
  organizerOverrideUsed?: boolean;
}

export interface DisputePolicySettings {
  policy: DisputePolicy;
  manualLockedMatchIds: string[]; // List of match IDs that have been manually locked
}

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  OPEN: 'Open',
  UNDER_REVIEW: 'Under Review',
  AWAITING_EVIDENCE: 'Awaiting Evidence',
  RESOLVED: 'Resolved',
  REJECTED: 'Rejected',
  CLOSED: 'Closed'
};

export const DISPUTE_PRIORITY_LABELS: Record<DisputePriority, string> = {
  LOW: 'Low',
  NORMAL: 'Normal',
  HIGH: 'High',
  CRITICAL: 'Critical'
};

export const DISPUTE_CATEGORY_LABELS: Record<DisputeCategory, string> = {
  RULE_VIOLATION: 'Rule Violation',
  CHEATING_SUSPICION: 'Cheating Suspicion',
  TECHNICAL_ISSUE: 'Technical Issue',
  EQUIPMENT_ISSUE: 'Equipment Issue'
};

export const DISPUTE_OUTCOME_LABELS: Record<DisputeOutcome, string> = {
  RESULT_CONFIRMED: 'Result Confirmed',
  RESULT_OVERTURNED: 'Result Overturned',
  REPLAY_REQUIRED: 'Replay Required',
  ADMIN_DECISION: 'Administrative Decision',
  DISQUALIFICATION: 'Disqualification'
};

export const STORAGE_KEY_DISPUTES = "bc_disputes";
export const STORAGE_KEY_DISPUTE_SETTINGS = "bc_dispute_settings_";

// State transitions helper to enforce business rules
export const isValidStateTransition = (current: DisputeStatus, next: DisputeStatus): boolean => {
  if (current === next) return true;
  
  // Closed disputes cannot be modified unless explicitly reopened (which resets status)
  if (current === 'CLOSED') {
    return false; // must go through reopen flow
  }
  
  // Resolved or Rejected disputes can be closed or moved back to review
  if (current === 'RESOLVED' || current === 'REJECTED') {
    return ['CLOSED', 'UNDER_REVIEW'].includes(next);
  }
  
  // Active states can transition to any other active state or resolution
  return true;
};
