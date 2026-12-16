/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Match } from "../types";
import { IncidentReport } from "../utils/officialEvidence";

export interface OfficialActivity {
  id: string;
  name: string;
  avatarUrl?: string;
  status: 'AVAILABLE' | 'BUSY' | 'OFFLINE';
  currentMatchId?: string;
  currentMatchDetails?: string;
  assignedMatchCount: number;
  nextMatchId?: string;
  nextMatchDetails?: string;
}

export interface OperationsStats {
  liveMatchesCount: number;
  readyMatchesCount: number;
  delayedMatchesCount: number;
  activeOfficialsCount: number;
  pendingIncidentsCount: number;
  activeAnnouncementsCount: number;
  completionPercentage: number;
  averageDelayMinutes: number;
  estimatedFinishTime: string;
}
