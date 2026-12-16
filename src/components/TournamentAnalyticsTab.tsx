/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Tournament } from "../types";
import { OrganizerAnalyticsDashboard } from "./OrganizerAnalyticsDashboard";

interface TournamentAnalyticsTabProps {
  tournament: Tournament;
  systemLogs: string[];
  currentUser?: any;
}

export const TournamentAnalyticsTab: React.FC<TournamentAnalyticsTabProps> = ({
  tournament,
  systemLogs,
  currentUser
}) => {
  return (
    <div className="space-y-6" id="tournament-analytics-wrapper-tab">
      <OrganizerAnalyticsDashboard 
        tournament={tournament} 
        systemLogs={systemLogs} 
        currentUser={currentUser}
      />
    </div>
  );
};
