import { TournamentFormat, ScoreRule, ResultEntryType, SubUnitType } from "../types";

export interface CompetitionMode {
  name: string;
  playersPerEntry: number;
  teamBased: boolean;
}

export type GameCategory = "Esports" | "Board Games" | "Card Games" | "Sports";

export interface GameMetadata {
  id: string;
  name: string;
  category: GameCategory;
  secondaryCategories?: GameCategory[];
  playerType: "INDIVIDUAL" | "TEAM";
  defaultTeamSize: number;
  supportedFormats: TournamentFormat[];
  minParticipants: number;
  maxParticipants: number;
  icon?: string;
  supportsBestOf: boolean;
  defaultMatchFormat: "BO1" | "BO3" | "BO5" | "Single Match";
  allowedMatchFormats?: ("BO1" | "BO3" | "BO5" | "BO7" | "Single Match")[];
  scoreRule: ScoreRule;
  subUnitType?: SubUnitType;
  competitionModes?: CompetitionMode[];
  resultEntryType?: ResultEntryType;
  arenaType?: string;
  platform?: "PC" | "Mobile" | "Sport" | "Online" | "Board";
  supportsTeams?: boolean;
  supportsDraws?: boolean;
  minTeamSize?: number | null;
  defaultSubstituteLimit?: number;
  active?: boolean;
  sortOrder?: number;
}

export function gameMatchesCategory(game: GameMetadata, targetCategory: GameCategory): boolean {
  return game.category === targetCategory || (game.secondaryCategories?.includes(targetCategory) ?? false);
}

export const GAME_CATALOG: GameMetadata[] = [
  // --- ESPORTS ---
  {
    id: "valorant",
    name: "Valorant",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 128,
    icon: "Swords",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES",
    competitionModes: [
      { name: "5v5", playersPerEntry: 5, teamBased: true }
    ]
  },
  {
    id: "cs2",
    name: "Counter-Strike 2",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 128,
    icon: "Swords",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "lol",
    name: "League of Legends",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 128,
    icon: "Sparkles",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "dota2",
    name: "Dota 2",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 128,
    icon: "Sparkles",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "r6s",
    name: "Rainbow Six Siege",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 128,
    icon: "Shield",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "overwatch2",
    name: "Overwatch 2",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 128,
    icon: "Zap",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "rocketleague",
    name: "Rocket League",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 3,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Flame",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    allowedMatchFormats: ["Single Match", "BO1", "BO3", "BO5", "BO7"],
    scoreRule: "BEST_OF_SERIES",
    competitionModes: [
      { name: "Duel (1v1)", playersPerEntry: 1, teamBased: false },
      { name: "Doubles (2v2)", playersPerEntry: 2, teamBased: true },
      { name: "Standard (3v3)", playersPerEntry: 3, teamBased: true }
    ]
  },
  {
    id: "fortnite",
    name: "Fortnite",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Compass",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "apexlegends",
    name: "Apex Legends",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 3,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 3,
    maxParticipants: 60,
    icon: "Target",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "pubgpc",
    name: "PUBG PC",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Skull",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "pubgmobile",
    name: "PUBG Mobile",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Smartphone",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE",
    competitionModes: [
      { name: "Solo", playersPerEntry: 1, teamBased: false },
      { name: "Duo", playersPerEntry: 2, teamBased: true },
      { name: "Squad", playersPerEntry: 4, teamBased: true }
    ]
  },
  {
    id: "bgmi",
    name: "BGMI",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Smartphone",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE",
    competitionModes: [
      { name: "Solo", playersPerEntry: 1, teamBased: false },
      { name: "Duo", playersPerEntry: 2, teamBased: true },
      { name: "Squad", playersPerEntry: 4, teamBased: true }
    ]
  },
  {
    id: "freefire",
    name: "Free Fire",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Smartphone",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE",
    competitionModes: [
      { name: "Solo", playersPerEntry: 1, teamBased: false },
      { name: "Duo", playersPerEntry: 2, teamBased: true },
      { name: "Squad", playersPerEntry: 4, teamBased: true }
    ]
  },
  {
    id: "freefiremax",
    name: "Free Fire MAX",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Smartphone",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE",
    competitionModes: [
      { name: "Solo", playersPerEntry: 1, teamBased: false },
      { name: "Duo", playersPerEntry: 2, teamBased: true },
      { name: "Squad", playersPerEntry: 4, teamBased: true }
    ]
  },
  {
    id: "cod",
    name: "Call of Duty",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Target",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "codmobile",
    name: "Call of Duty Mobile",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Smartphone",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "codmobile_br",
    name: "Call of Duty: Mobile (Battle Royale)",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.BATTLE_ROYALE
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Smartphone",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE",
    competitionModes: [
      { name: "Solo", playersPerEntry: 1, teamBased: false },
      { name: "Duo", playersPerEntry: 2, teamBased: true },
      { name: "Squad", playersPerEntry: 4, teamBased: true }
    ]
  },
  {
    id: "codmobile_mp",
    name: "Call of Duty: Mobile (Multiplayer)",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Smartphone",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES",
    competitionModes: [
      { name: "5v5 Search & Destroy", playersPerEntry: 5, teamBased: true },
      { name: "5v5 Hardpoint", playersPerEntry: 5, teamBased: true }
    ]
  },
  {
    id: "codwarzone",
    name: "Call of Duty: Warzone",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 4,
    supportedFormats: [
      TournamentFormat.BATTLE_ROYALE
    ],
    minParticipants: 4,
    maxParticipants: 100,
    icon: "Target",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "mobilelegends",
    name: "Mobile Legends",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Smartphone",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "honorofkings",
    name: "Honor of Kings",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Crown",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "arenaofvalor",
    name: "Arena of Valor",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Swords",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "clashroyale",
    name: "Clash Royale",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Smartphone",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "clashofclans",
    name: "Clash of Clans",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Home",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "brawlstars",
    name: "Brawl Stars",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 3,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Star",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "eafc",
    name: "EA FC",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Gamepad2",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "efootball",
    name: "eFootball",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Gamepad2",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "tft",
    name: "Teamfight Tactics",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 128,
    icon: "Coins",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "hearthstone",
    name: "Hearthstone",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 256,
    icon: "Layers",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "marvelrivals",
    name: "Marvel Rivals",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 6,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Zap",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "pokemonunite",
    name: "Pokémon Unite",
    category: "Esports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Flame",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "sf6",
    name: "Street Fighter",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 512,
    icon: "Swords",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "tekken8",
    name: "Tekken",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 512,
    icon: "Swords",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "mk1",
    name: "Mortal Kombat",
    category: "Esports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 512,
    icon: "Swords",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  // --- BOARD GAMES & ONLINE CHESS ---
  {
    id: "chess",
    name: "Chess",
    category: "Esports",
    secondaryCategories: ["Board Games"],
    platform: "Online",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SWISS,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 256,
    icon: "Crown",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "BRACKET_WINNER_ONLY",
    competitionModes: [
      { name: "Individual", playersPerEntry: 1, teamBased: false }
    ]
  },
  {
    id: "carrom",
    name: "Carrom",
    category: "Board Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Disc",
    supportsBestOf: true,
    defaultMatchFormat: "Single Match",
    allowedMatchFormats: [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    scoreRule: "BEST_OF_SERIES",
    subUnitType: "GAME",
    competitionModes: [
      { name: "Singles", playersPerEntry: 1, teamBased: false },
      { name: "Doubles", playersPerEntry: 2, teamBased: true },
      { name: "Mixed Doubles", playersPerEntry: 2, teamBased: true }
    ]
  },
  {
    id: "checkers",
    name: "Checkers",
    category: "Board Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Grid",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },

  // --- CARD GAMES ---
  {
    id: "poker",
    name: "Poker",
    category: "Card Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 4,
    maxParticipants: 200,
    icon: "Layers",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "bridge",
    name: "Bridge",
    category: "Card Games",
    playerType: "TEAM",
    defaultTeamSize: 2,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SWISS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 4,
    maxParticipants: 64,
    icon: "Layers",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },

  // --- SPORTS ---
  {
    id: "football",
    name: "Football",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 11,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE",
    competitionModes: [
      { name: "5-a-side", playersPerEntry: 5, teamBased: true },
      { name: "7-a-side", playersPerEntry: 7, teamBased: true },
      { name: "11-a-side", playersPerEntry: 11, teamBased: true }
    ]
  },
  {
    id: "futsal",
    name: "Futsal",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "basketball",
    name: "Basketball",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 5,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Target",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE",
    competitionModes: [
      { name: "3x3", playersPerEntry: 3, teamBased: true },
      { name: "5v5", playersPerEntry: 5, teamBased: true }
    ]
  },
  {
    id: "volleyball",
    name: "Volleyball",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 6,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "cricket",
    name: "Cricket",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 11,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "BRACKET_WINNER_ONLY",
    competitionModes: [
      { name: "6-a-side", playersPerEntry: 6, teamBased: true },
      { name: "8-a-side", playersPerEntry: 8, teamBased: true },
      { name: "11-a-side", playersPerEntry: 11, teamBased: true }
    ]
  },
  {
    id: "kabaddi",
    name: "Kabaddi",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 7,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Shield",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    allowedMatchFormats: [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    scoreRule: "BEST_OF_SERIES",
    subUnitType: "SET"
  },
  {
    id: "khokho",
    name: "Kho Kho",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 12,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "badminton",
    name: "Badminton",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Activity",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES",
    subUnitType: "SET",
    competitionModes: [
      { name: "Singles", playersPerEntry: 1, teamBased: false },
      { name: "Doubles", playersPerEntry: 2, teamBased: true },
      { name: "Mixed Doubles", playersPerEntry: 2, teamBased: true }
    ]
  },
  {
    id: "tabletennis",
    name: "Table Tennis",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Activity",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES",
    subUnitType: "GAME",
    competitionModes: [
      { name: "Singles", playersPerEntry: 1, teamBased: false },
      { name: "Doubles", playersPerEntry: 2, teamBased: true },
      { name: "Mixed Doubles", playersPerEntry: 2, teamBased: true }
    ]
  },
  {
    id: "tennis",
    name: "Tennis",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Activity",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES",
    subUnitType: "SET",
    competitionModes: [
      { name: "Singles", playersPerEntry: 1, teamBased: false },
      { name: "Doubles", playersPerEntry: 2, teamBased: true },
      { name: "Mixed Doubles", playersPerEntry: 2, teamBased: true }
    ]
  },
  {
    id: "squash",
    name: "Squash",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.SWISS
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Activity",
    supportsBestOf: true,
    defaultMatchFormat: "BO3",
    scoreRule: "BEST_OF_SERIES"
  },
  {
    id: "baseball",
    name: "Baseball",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 9,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "softball",
    name: "Softball",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 9,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "hockey",
    name: "Hockey",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 11,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "rugby",
    name: "Rugby",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 15,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Shield",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "handball",
    name: "Handball",
    category: "Sports",
    playerType: "TEAM",
    defaultTeamSize: 7,
    supportedFormats: [
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS,
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Trophy",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "athletics",
    name: "Athletics",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Activity",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "swimming",
    name: "Swimming",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN,
      TournamentFormat.GROUP_STAGE_PLAYOFFS
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Activity",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "8ballpool",
    name: "8 Ball Pool",
    category: "Board Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Circle",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "snooker",
    name: "Snooker",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.DOUBLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Circle",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "golf",
    name: "Golf",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 128,
    icon: "Target",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "boxing",
    name: "Boxing",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Shield",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "BRACKET_WINNER_ONLY"
  },
  {
    id: "bowling",
    name: "Bowling",
    category: "Sports",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Target",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "ludo",
    name: "Ludo",
    category: "Board Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Grid",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "BRACKET_WINNER_ONLY"
  },
  {
    id: "uno",
    name: "Uno",
    category: "Card Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Layers",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  },
  {
    id: "monopoly",
    name: "Monopoly",
    category: "Board Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 32,
    icon: "Grid",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "BRACKET_WINNER_ONLY"
  },
  {
    id: "scrabble",
    name: "Scrabble",
    category: "Board Games",
    playerType: "INDIVIDUAL",
    defaultTeamSize: 1,
    supportedFormats: [
      TournamentFormat.SINGLE_ELIMINATION,
      TournamentFormat.ROUND_ROBIN
    ],
    minParticipants: 2,
    maxParticipants: 64,
    icon: "Grid",
    supportsBestOf: false,
    defaultMatchFormat: "Single Match",
    scoreRule: "NUMERIC_SCORE"
  }
];

/**
 * Authoritative Canonical Game Aliases.
 * Normalized alias query (lowercase, spaces, no punctuation) -> Canonical Game ID
 */
export const KNOWN_GAME_ALIASES: Record<string, string> = {
  // Traditional sports & variations
  "soccer": "football",
  "association football": "football",
  "ping pong": "tabletennis",
  "pool": "8ballpool",
  "8 ball pool": "8ballpool",
  "snooker": "snooker",
  "lawn tennis": "tennis",

  // Battle Royale
  "battlegrounds mobile india": "bgmi",
  "apex": "apexlegends",
  "apex legends": "apexlegends",
  "pubg": "pubgpc",
  "pubg pc": "pubgpc",
  "pubg mobile": "pubgmobile",
  "garena free fire": "freefire",
  "free fire": "freefire",
  "free fire max": "freefiremax",
  "cod warzone": "codwarzone",
  "call of duty warzone": "codwarzone",
  "warzone": "codwarzone",
  "cod mobile br": "codmobile_br",
  "call of duty mobile br": "codmobile_br",

  // Shooters & Esports
  "counter strike 2": "cs2",
  "counter strike": "cs2",
  "cs 2": "cs2",
  "csgo": "cs2",
  "cs go": "cs2",
  "rainbow six": "r6s",
  "rainbow six siege": "r6s",
  "overwatch": "overwatch2",
  "cod": "cod",
  "call of duty": "cod",
  "cod mobile": "codmobile",
  "call of duty mobile": "codmobile",
  "cod mobile mp": "codmobile_mp",
  "call of duty mobile mp": "codmobile_mp",
  "league of legends": "lol",
  "dota": "dota2",
  "dota 2": "dota2",
  "rocket league": "rocketleague",
  "rl": "rocketleague",
  "tekken 8": "tekken8",
  "tekken 7": "tekken8",
  "tekken": "tekken8",
  "street fighter 6": "sf6",
  "street fighter": "sf6",
  "mortal kombat 1": "mk1",
  "mortal kombat": "mk1",

  // Sports sims
  "ea fc": "eafc",
  "fifa": "eafc",
  "fifa 23": "eafc",
  "fifa 24": "eafc",
  "ea sports fc": "eafc",
  "ea sports fc 24": "eafc",
  "ea fc 24": "eafc",
  "fc 24": "eafc",
  "pes": "efootball",
  "pro evolution soccer": "efootball",

  // Strategy & Auto-battler
  "teamfight tactics": "tft",
  "team fight tactics": "tft",
  "tft": "tft",

  // Casual & Board
  "ludo king": "ludo"
};

export function getResultEntryTypeForGame(gameName: string): ResultEntryType {
  if (!gameName) return ResultEntryType.NUMERIC_SCORE;
  const clean = gameName.toLowerCase().trim();

  // 1. Specific custom match rules based on the game catalog names
  // WIN_DRAW_LOSS: Chess
  if (["chess"].includes(clean)) {
    return ResultEntryType.WIN_DRAW_LOSS;
  }

  // PLACEMENT: Battle Royale games (BGMI, PUBG, Fortnite, Warzone, Apex, Free fire)
  if (["bgmi", "pubg", "pubg mobile", "pubg pc", "fortnite", "apex legends", "apex", "free fire", "free fire max", "codwarzone", "warzone", "call of duty: warzone", "call of duty: mobile (battle royale)"].includes(clean)) {
    return ResultEntryType.PLACEMENT;
  }

  // CRICKET_SCORE: Cricket
  if (["cricket"].includes(clean)) {
    return ResultEntryType.CRICKET_SCORE;
  }

  // SUB_UNIT_WINNER: Any game that supports Best-Of series with MAP, GAME, SET, or ROUND sub-units
  // (Dota 2, CS2, Valorant, LoL, Tennis, Badminton, Kabaddi, Table Tennis, Tekken, Carrom, etc.)
  const matchedCatalogGame = GAME_CATALOG.find(g => 
    g.name.toLowerCase() === clean || 
    g.id.toLowerCase() === clean ||
    (KNOWN_GAME_ALIASES[clean] && g.id.toLowerCase() === KNOWN_GAME_ALIASES[clean])
  );
  if (matchedCatalogGame && matchedCatalogGame.supportsBestOf) {
    const subUnit = matchedCatalogGame.subUnitType || getSubUnitTypeForGame(matchedCatalogGame);
    if (subUnit !== 'NONE') {
      return ResultEntryType.SUB_UNIT_WINNER;
    }
  }

  // NUMERIC_SCORE: Football, Basketball, EA Sports FC / FIFA, etc.
  if (["football", "soccer", "futsal", "basketball", "khokho", "kho kho", "baseball", "softball", "hockey", "rugby", "handball", "athletics", "swimming", "poker", "bridge", "clash of clans", "tft", "teamfight tactics", "eafc", "efootball", "fifa", "ea sports fc", "ea sports fc 24"].includes(clean)) {
    return ResultEntryType.NUMERIC_SCORE;
  }

  return ResultEntryType.NUMERIC_SCORE;
}

export function getSubUnitTypeForGame(game: Partial<GameMetadata>): SubUnitType {
  if (game.subUnitType) return game.subUnitType;
  const id = (game.id || "").toLowerCase().trim();
  const name = (game.name || "").toLowerCase().trim();

  // 1. Explicit NONE games: EA FC / FIFA, Football, Basketball, Cricket, BR, Chess, etc.
  if ([
    "eafc", "fifa", "efootball", "football", "soccer", "futsal", "basketball",
    "cricket", "baseball", "softball", "hockey", "rugby", "handball", "athletics",
    "swimming", "boxing", "golf", "bowling", "snooker", "8ballpool",
    "chess",
    "fortnite", "apexlegends", "pubgpc", "pubgmobile", "bgmi", "freefire", "freefiremax",
    "codmobile_br", "codwarzone", "tft", "clashofclans", "ludo", "uno", "monopoly", "scrabble",
    "poker", "bridge", "checkers", "khokho"
  ].includes(id) || [
    "ea sports fc", "fifa", "ea fc", "cricket", "football", "soccer", "chess"
  ].some(x => name.includes(x))) {
    return 'NONE';
  }

  // 2. MAP games: CS2, Valorant, R6S, Overwatch 2, Call of Duty, Marvel Rivals
  if ([
    "cs2", "valorant", "r6s", "overwatch2", "cod", "codmobile", "codmobile_mp", "marvelrivals"
  ].includes(id) || ["counter-strike", "counter strike", "rainbow six", "call of duty", "overwatch"].some(x => name.includes(x))) {
    return 'MAP';
  }

  // 3. SET games: Tennis (lawn), Badminton, Kabaddi, Volleyball (exclude table tennis)
  if ([
    "tennis", "badminton", "kabaddi", "volleyball"
  ].includes(id) || (name.includes("tennis") && !name.includes("table")) || name.includes("badminton") || name.includes("kabaddi")) {
    return 'SET';
  }

  // 4. ROUND games: Tekken, Street Fighter, Mortal Kombat
  if ([
    "tekken8", "tekken", "sf6", "mk1"
  ].includes(id) || ["tekken", "street fighter", "mortal kombat"].some(x => name.includes(x))) {
    return 'ROUND';
  }

  // 5. GAME games: Dota 2, League of Legends, Mobile Legends, Honor of Kings, Arena of Valor,
  // Table Tennis, Carrom, Rocket League, Clash Royale, Brawl Stars, Pokemon Unite, Hearthstone, Squash
  if ([
    "dota2", "lol", "mobilelegends", "honorofkings", "arenaofvalor",
    "tabletennis", "carrom", "rocketleague", "clashroyale", "brawlstars", "pokemonunite",
    "hearthstone", "squash"
  ].includes(id) || [
    "dota", "league of legends", "table tennis", "carrom", "clash royale", "brawl stars"
  ].some(x => name.includes(x))) {
    return 'GAME';
  }

  if (game.supportsBestOf) {
    return 'GAME';
  }

  return 'NONE';
}

// Dynamically assign resultEntryType and new metadata to keep GAME_CATALOG fully defined and compliant
GAME_CATALOG.forEach(game => {
  game.subUnitType = game.subUnitType || getSubUnitTypeForGame(game);
  game.resultEntryType = (game.supportsBestOf && game.subUnitType !== 'NONE')
    ? ResultEntryType.SUB_UNIT_WINNER
    : getResultEntryTypeForGame(game.name);

  // Future-use metadata platform assignment
  if (game.platform) {
    // Explicit platform configured (e.g. Online for competitive Chess)
  } else if (game.category === "Sports") {
    game.platform = "Sport";
  } else if (game.category === "Board Games" || game.category === "Card Games") {
    game.platform = "Board";
  } else if ([
    "bgmi", "pubgmobile", "freefire", "freefiremax", "codmobile",
    "codmobile_br", "codmobile_mp", "mobilelegends", "pokemonunite",
    "honorofkings", "brawlstars", "clashroyale", "clashofclans", "arenaofvalor"
  ].includes(game.id)) {
    game.platform = "Mobile";
  } else {
    game.platform = "PC";
  }

  // Future-use metadata arenaType assignment
  if ([
    "bgmi", "pubgmobile", "freefire", "freefiremax", "codmobile_br",
    "fortnite", "apexlegends", "codwarzone", "pubg"
  ].includes(game.id)) {
    game.arenaType = "Battle Arena";
  } else if ([
    "chess", "tekken8", "sf6", "mk1", "badminton", "tennis",
    "tabletennis", "carrom", "brawlstars", "clashroyale", "fifa", "eafc", "efootball"
  ].includes(game.id)) {
    game.arenaType = "Clash Arena";
  } else {
    game.arenaType = "Squad Arena";
  }

  // Future-use metadata supportsTeams assignment
  game.supportsTeams = game.playerType === "TEAM";
  if (game.supportsDraws === undefined) {
    game.supportsDraws = [
      "football",
      "futsal",
      "eafc",
      "efootball",
      "chess",
      "checkers",
      "hockey",
      "cricket",
      "rugby",
      "handball",
    ].includes(game.id);
  }
  if (game.defaultSubstituteLimit === undefined) {
    game.defaultSubstituteLimit = game.id === "valorant" ? 2 : game.id === "cricket" ? 4 : 0;
  }
  if (game.minTeamSize === undefined) {
    const teamModes = (game.competitionModes || []).filter(m => m.teamBased).map(m => m.playersPerEntry);
    game.minTeamSize = teamModes.length > 0
      ? Math.min(...teamModes)
      : (game.playerType === "TEAM" ? (game.defaultTeamSize ?? 5) : null);
  }
  if (game.active === undefined) {
    game.active = true;
  }
});

let catalogSnapshot: GameMetadata[] = [...GAME_CATALOG];
let hydratedFromApi = false;
const catalogListeners = new Set<() => void>();

export function isGameCatalogHydratedFromApi(): boolean {
  return hydratedFromApi;
}

export function getGameCatalogSnapshot(): GameMetadata[] {
  return catalogSnapshot;
}

export function subscribeGameCatalog(listener: () => void): () => void {
  catalogListeners.add(listener);
  return () => {
    catalogListeners.delete(listener);
  };
}

export function replaceCatalogFromBackend(
  games: GameMetadata[],
  aliases?: Record<string, string>
): void {
  if (!Array.isArray(games) || games.length === 0) {
    return;
  }

  GAME_CATALOG.splice(0, GAME_CATALOG.length, ...games);

  if (aliases && typeof aliases === "object") {
    for (const key of Object.keys(KNOWN_GAME_ALIASES)) {
      delete KNOWN_GAME_ALIASES[key];
    }
    for (const [alias, targetId] of Object.entries(aliases)) {
      if (alias && targetId) {
        KNOWN_GAME_ALIASES[alias] = targetId;
      }
    }
  }

  hydratedFromApi = true;
  catalogSnapshot = [...GAME_CATALOG];
  catalogListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  });
}

