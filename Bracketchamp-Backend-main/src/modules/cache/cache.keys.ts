export class CacheKeys {
  static getTournamentKey(id: string): string {
    return `tournament:${id}`;
  }

  static getTournamentListKey(queryHash: string): string {
    return `tournaments:list:${queryHash}`;
  }

  static getTournamentListPattern(): string {
    return 'tournaments:list*';
  }

  static getBracketKey(tournamentId: string, stageId?: string): string {
    return stageId ? `bracket:${tournamentId}:stage:${stageId}` : `bracket:${tournamentId}`;
  }

  static getBracketPattern(tournamentId?: string): string {
    return tournamentId ? `bracket:${tournamentId}*` : 'bracket:*';
  }

  static getBracketsListKey(tournamentId: string): string {
    return `brackets:${tournamentId}`;
  }

  static getBracketsListPattern(tournamentId?: string): string {
    return tournamentId ? `brackets:${tournamentId}*` : 'brackets:*';
  }

  static getStandingsKey(tournamentId: string, stageId?: string): string {
    return stageId ? `standings:${tournamentId}:stage:${stageId}` : `standings:${tournamentId}`;
  }

  static getStandingsPattern(tournamentId?: string): string {
    return tournamentId ? `standings:${tournamentId}*` : 'standings:*';
  }

  static getStatisticsKey(tournamentId: string): string {
    return `statistics:${tournamentId}`;
  }

  static getLeaderboardKey(queryHash: string): string {
    return `leaderboards:${queryHash}`;
  }

  static getLeaderboardPattern(tournamentId?: string): string {
    return tournamentId ? `leaderboards:${tournamentId}*` : 'leaderboards*';
  }

  static getPublicApiKey(path: string, queryHash: string, stageId?: string): string {
    return stageId ? `public_api:${path}:${queryHash}:stage:${stageId}` : `public_api:${path}:${queryHash}`;
  }

  static getPublicApiPattern(tournamentId?: string): string {
    return tournamentId ? `public_api:*:${tournamentId}*` : 'public_api*';
  }
}
