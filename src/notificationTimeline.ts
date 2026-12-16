/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppNotification } from "./notificationTypes";

export interface JourneyStep {
  id: string;
  stageKey: string;
  title: string;
  description: string;
  timestamp?: string;
  status: 'completed' | 'current' | 'upcoming' | 'failed';
  icon: string;
}

/**
 * Standard stages of a Player's Tournament Journey
 */
export const JOURNEY_STAGES = [
  { key: 'REGISTRATION_SUBMITTED', title: 'Registration Submitted', desc: 'Your entry has been submitted to the organizer.', icon: 'ClipboardList' },
  { key: 'REGISTRATION_APPROVED', title: 'Registration Approved', desc: 'Roster verified and approved to compete.', icon: 'CheckCircle' },
  { key: 'CHECK_IN_OPEN', title: 'Check-in Open', desc: 'Pre-tournament check-in window is active.', icon: 'Clock' },
  { key: 'CHECKED_IN', title: 'Checked In', desc: 'Successfully checked in and marked ready.', icon: 'UserCheck' },
  { key: 'BRACKET_GENERATED', title: 'Bracket Generated', desc: 'Matches scheduled and arenas allocated.', icon: 'GitFork' },
  { key: 'ROUND_1_READY', title: 'Round 1 Active', desc: 'First round matchup is live and ready.', icon: 'Gamepad2' },
  { key: 'FIRST_MATCH_RESULT', title: 'First Match Finished', desc: 'Recorded outcome of your initial match.', icon: 'Award' },
  { key: 'QUARTERFINAL_QUALIFIED', title: 'Quarterfinals Qualified', desc: 'Advanced to the final eight competitors.', icon: 'TrendingUp' },
  { key: 'SEMIFINAL_QUALIFIED', title: 'Semifinals Qualified', desc: 'Top four spot secured.', icon: 'Zap' },
  { key: 'FINAL_QUALIFIED', title: 'Finals Qualified', desc: 'Championship match contender.', icon: 'Trophy' },
  { key: 'CHAMPION', title: 'Tournament Champion', desc: 'Winner of the Grand Finals!', icon: 'Crown' }
];

/**
 * Builds a chronological player journey for a specific tournament and player based on historical notifications
 */
export function buildPlayerJourney(
  notifications: AppNotification[],
  tournamentId?: string,
  userId?: string
): JourneyStep[] {
  // Filter notifications relevant to this tournament (or general if none specified)
  const relevantNotifs = notifications.filter(n => {
    const matchesTourney = !tournamentId || n.relatedTournamentId === tournamentId || n.tournamentId === tournamentId;
    const matchesUser = !userId || n.recipientId === userId || n.userId === userId || n.recipientId === 'all';
    return matchesTourney && matchesUser;
  });

  // Sort oldest first to parse progression chronologically
  const sortedNotifs = [...relevantNotifs].sort((a, b) => 
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const journeySteps: JourneyStep[] = [];
  const processedKeys = new Set<string>();

  // Helper to add journey step safely preventing duplicates
  const addStep = (key: string, title: string, desc: string, timestamp: string, status: 'completed' | 'current', icon: string) => {
    if (processedKeys.has(key)) {
      // Update existing step with latest timestamp if relevant, but do not duplicate
      const index = journeySteps.findIndex(s => s.stageKey === key);
      if (index !== -1) {
        journeySteps[index].timestamp = timestamp;
      }
      return;
    }
    processedKeys.add(key);
    journeySteps.push({
      id: `journey-${key}-${Date.now()}`,
      stageKey: key,
      title,
      description: desc,
      timestamp,
      status,
      icon
    });
  };

  // Map notifications to journey steps
  sortedNotifs.forEach(n => {
    const cat = n.category;
    const msg = n.message.toLowerCase();
    const title = n.title.toLowerCase();

    if (title.includes("registration submitted") || msg.includes("registration has been submitted") || msg.includes("registered for")) {
      addStep('REGISTRATION_SUBMITTED', 'Registration Submitted', n.message, n.createdAt, 'completed', 'ClipboardList');
    }
    else if (title.includes("approved") || msg.includes("approved to participate") || msg.includes("registration approved")) {
      // Mark registration submitted as completed if not already there
      if (!processedKeys.has('REGISTRATION_SUBMITTED')) {
        addStep('REGISTRATION_SUBMITTED', 'Registration Submitted', 'Your entry has been submitted to the organizer.', new Date(new Date(n.createdAt).getTime() - 60000).toISOString(), 'completed', 'ClipboardList');
      }
      addStep('REGISTRATION_APPROVED', 'Registration Approved', n.message, n.createdAt, 'completed', 'CheckCircle');
    }
    else if (title.includes("check-in open") || msg.includes("check-in is now open") || msg.includes("check-in window")) {
      addStep('CHECK_IN_OPEN', 'Check-in Open', n.message, n.createdAt, 'completed', 'Clock');
    }
    else if (msg.includes("checked in") || title.includes("checked in")) {
      if (!processedKeys.has('CHECK_IN_OPEN')) {
        addStep('CHECK_IN_OPEN', 'Check-in Open', 'Check-in window is open for the tournament.', new Date(new Date(n.createdAt).getTime() - 60000).toISOString(), 'completed', 'Clock');
      }
      addStep('CHECKED_IN', 'Checked In', n.message, n.createdAt, 'completed', 'UserCheck');
    }
    else if (title.includes("bracket generated") || msg.includes("bracket has been officially generated")) {
      addStep('BRACKET_GENERATED', 'Bracket Generated', n.message, n.createdAt, 'completed', 'GitFork');
    }
    else if (title.includes("match ready") || msg.includes("winners semifinals match") || title.includes("upcoming match")) {
      addStep('ROUND_1_READY', 'Match Active', n.message, n.createdAt, 'completed', 'Gamepad2');
    }
    else if (title.includes("victory") || title.includes("defeat") || title.includes("match finished") || msg.includes("defeated") || msg.includes("congratulations! you defeated")) {
      addStep('FIRST_MATCH_RESULT', 'Match Results Recorded', n.message, n.createdAt, 'completed', 'Award');
      if (msg.includes("quarterfinals")) {
        addStep('QUARTERFINAL_QUALIFIED', 'Quarterfinals Qualified', n.message, n.createdAt, 'completed', 'TrendingUp');
      }
      if (msg.includes("semifinals")) {
        addStep('SEMIFINAL_QUALIFIED', 'Semifinals Qualified', n.message, n.createdAt, 'completed', 'Zap');
      }
      if (msg.includes("final") && !msg.includes("quarter") && !msg.includes("semi")) {
        addStep('FINAL_QUALIFIED', 'Finals Qualified', n.message, n.createdAt, 'completed', 'Trophy');
      }
    }
    else if (title.includes("champion") || msg.includes("champion") || msg.includes("won the tournament")) {
      addStep('CHAMPION', 'Tournament Champion', n.message, n.createdAt, 'completed', 'Crown');
    }
  });

  // Calculate missing stages in progression to show upcoming steps
  const completedStages = journeySteps.map(s => s.stageKey);
  
  // If we have nothing, seed a default Registration Submitted as current
  if (journeySteps.length === 0) {
    return JOURNEY_STAGES.map((s, index) => ({
      id: `journey-stub-${s.key}`,
      stageKey: s.key,
      title: s.title,
      description: s.desc,
      status: index === 0 ? 'current' : 'upcoming',
      icon: s.icon
    }));
  }

  // Find latest completed index
  let latestCompletedIdx = -1;
  JOURNEY_STAGES.forEach((s, idx) => {
    if (completedStages.includes(s.key)) {
      latestCompletedIdx = idx;
    }
  });

  // Build the complete timeline (completed, current, upcoming)
  const fullTimeline: JourneyStep[] = [];

  JOURNEY_STAGES.forEach((s, idx) => {
    const existing = journeySteps.find(js => js.stageKey === s.key);
    if (existing) {
      // It's completed
      fullTimeline.push(existing);
    } else {
      // Not completed yet
      let status: 'completed' | 'current' | 'upcoming' = 'upcoming';
      if (idx === latestCompletedIdx + 1) {
        status = 'current';
      }
      fullTimeline.push({
        id: `journey-unlocked-${s.key}`,
        stageKey: s.key,
        title: s.title,
        description: s.desc,
        status,
        icon: s.icon
      });
    }
  });

  return fullTimeline;
}
