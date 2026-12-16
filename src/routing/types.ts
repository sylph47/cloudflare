export interface MatchRouteConfig {
  nextMatchId?: string;
  nextMatchSlot?: 'A' | 'B';
  losersNextMatchId?: string;
  losersNextMatchSlot?: 'A' | 'B';
}

export type RoutingTable = Record<string, MatchRouteConfig>;
