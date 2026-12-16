/**
 * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY.
 * 
 * Generated from src/data/gameCatalog.ts and src/utils/gameRules.ts
 * by scripts/sync-canonical-game-rules.ts.
 * Run `npm run sync:rules` to regenerate.
 */

export interface CanonicalGameDefinition {
  id: string;
  name: string;
  category: 'Esports' | 'Board Games' | 'Card Games' | 'Sports';
  secondaryCategories?: ('Esports' | 'Board Games' | 'Card Games' | 'Sports')[];
  supportsBestOf: boolean;
  supportsDraws: boolean;
  defaultMatchFormat: 'BO1' | 'BO3' | 'BO5' | 'Single Match';
  allowedMatchFormats: ('BO1' | 'BO3' | 'BO5' | 'BO7' | 'Single Match')[];
  scoreRule: string;
  subUnitType: string;
}

export interface ResolvedCanonicalGameRule {
  id?: string;
  name: string;
  category: string;
  supportsBestOf: boolean;
  supportsDraws: boolean;
  defaultMatchFormat: 'BO1' | 'BO3' | 'BO5' | 'Single Match';
  allowedMatchFormats: ('BO1' | 'BO3' | 'BO5' | 'BO7' | 'Single Match')[];
  scoreRule: string;
  subUnitType: string;
  isCustom: boolean;
}

// Alias for backwards compatibility
export type ResolvedBackendGameRule = ResolvedCanonicalGameRule;

/**
 * Authoritative canonical game definitions derived from GAME_CATALOG.
 */
export const CANONICAL_CATALOG_GAMES: Record<string, CanonicalGameDefinition> = {
  "valorant": {
    "id": "valorant",
    "name": "Valorant",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "cs2": {
    "id": "cs2",
    "name": "Counter-Strike 2",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "lol": {
    "id": "lol",
    "name": "League of Legends",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "dota2": {
    "id": "dota2",
    "name": "Dota 2",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "r6s": {
    "id": "r6s",
    "name": "Rainbow Six Siege",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "overwatch2": {
    "id": "overwatch2",
    "name": "Overwatch 2",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "rocketleague": {
    "id": "rocketleague",
    "name": "Rocket League",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5",
      "BO7"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "fortnite": {
    "id": "fortnite",
    "name": "Fortnite",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "apexlegends": {
    "id": "apexlegends",
    "name": "Apex Legends",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "pubgpc": {
    "id": "pubgpc",
    "name": "PUBG PC",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "pubgmobile": {
    "id": "pubgmobile",
    "name": "PUBG Mobile",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "bgmi": {
    "id": "bgmi",
    "name": "BGMI",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "freefire": {
    "id": "freefire",
    "name": "Free Fire",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "freefiremax": {
    "id": "freefiremax",
    "name": "Free Fire MAX",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "cod": {
    "id": "cod",
    "name": "Call of Duty",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "codmobile": {
    "id": "codmobile",
    "name": "Call of Duty Mobile",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "codmobile_br": {
    "id": "codmobile_br",
    "name": "Call of Duty: Mobile (Battle Royale)",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "codmobile_mp": {
    "id": "codmobile_mp",
    "name": "Call of Duty: Mobile (Multiplayer)",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "codwarzone": {
    "id": "codwarzone",
    "name": "Call of Duty: Warzone",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "mobilelegends": {
    "id": "mobilelegends",
    "name": "Mobile Legends",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "honorofkings": {
    "id": "honorofkings",
    "name": "Honor of Kings",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "arenaofvalor": {
    "id": "arenaofvalor",
    "name": "Arena of Valor",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "clashroyale": {
    "id": "clashroyale",
    "name": "Clash Royale",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "clashofclans": {
    "id": "clashofclans",
    "name": "Clash of Clans",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "brawlstars": {
    "id": "brawlstars",
    "name": "Brawl Stars",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "eafc": {
    "id": "eafc",
    "name": "EA FC",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "efootball": {
    "id": "efootball",
    "name": "eFootball",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "tft": {
    "id": "tft",
    "name": "Teamfight Tactics",
    "category": "Esports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "hearthstone": {
    "id": "hearthstone",
    "name": "Hearthstone",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "marvelrivals": {
    "id": "marvelrivals",
    "name": "Marvel Rivals",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "MAP"
  },
  "pokemonunite": {
    "id": "pokemonunite",
    "name": "Pokémon Unite",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "sf6": {
    "id": "sf6",
    "name": "Street Fighter",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "ROUND"
  },
  "tekken8": {
    "id": "tekken8",
    "name": "Tekken",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "ROUND"
  },
  "mk1": {
    "id": "mk1",
    "name": "Mortal Kombat",
    "category": "Esports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "ROUND"
  },
  "chess": {
    "id": "chess",
    "name": "Chess",
    "category": "Esports",
    "secondaryCategories": [
      "Board Games"
    ],
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "BRACKET_WINNER_ONLY",
    "subUnitType": "NONE"
  },
  "carrom": {
    "id": "carrom",
    "name": "Carrom",
    "category": "Board Games",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "checkers": {
    "id": "checkers",
    "name": "Checkers",
    "category": "Board Games",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "poker": {
    "id": "poker",
    "name": "Poker",
    "category": "Card Games",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "bridge": {
    "id": "bridge",
    "name": "Bridge",
    "category": "Card Games",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "football": {
    "id": "football",
    "name": "Football",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "futsal": {
    "id": "futsal",
    "name": "Futsal",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "basketball": {
    "id": "basketball",
    "name": "Basketball",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "volleyball": {
    "id": "volleyball",
    "name": "Volleyball",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "SET"
  },
  "cricket": {
    "id": "cricket",
    "name": "Cricket",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "BRACKET_WINNER_ONLY",
    "subUnitType": "NONE"
  },
  "kabaddi": {
    "id": "kabaddi",
    "name": "Kabaddi",
    "category": "Sports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "SET"
  },
  "khokho": {
    "id": "khokho",
    "name": "Kho Kho",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "badminton": {
    "id": "badminton",
    "name": "Badminton",
    "category": "Sports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "SET"
  },
  "tabletennis": {
    "id": "tabletennis",
    "name": "Table Tennis",
    "category": "Sports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "tennis": {
    "id": "tennis",
    "name": "Tennis",
    "category": "Sports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "SET"
  },
  "squash": {
    "id": "squash",
    "name": "Squash",
    "category": "Sports",
    "supportsBestOf": true,
    "supportsDraws": false,
    "defaultMatchFormat": "BO3",
    "allowedMatchFormats": [
      "Single Match",
      "BO1",
      "BO3",
      "BO5"
    ],
    "scoreRule": "BEST_OF_SERIES",
    "subUnitType": "GAME"
  },
  "baseball": {
    "id": "baseball",
    "name": "Baseball",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "softball": {
    "id": "softball",
    "name": "Softball",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "hockey": {
    "id": "hockey",
    "name": "Hockey",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "rugby": {
    "id": "rugby",
    "name": "Rugby",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "handball": {
    "id": "handball",
    "name": "Handball",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": true,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "athletics": {
    "id": "athletics",
    "name": "Athletics",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "swimming": {
    "id": "swimming",
    "name": "Swimming",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "8ballpool": {
    "id": "8ballpool",
    "name": "8 Ball Pool",
    "category": "Board Games",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "snooker": {
    "id": "snooker",
    "name": "Snooker",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "golf": {
    "id": "golf",
    "name": "Golf",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "boxing": {
    "id": "boxing",
    "name": "Boxing",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "BRACKET_WINNER_ONLY",
    "subUnitType": "NONE"
  },
  "bowling": {
    "id": "bowling",
    "name": "Bowling",
    "category": "Sports",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "ludo": {
    "id": "ludo",
    "name": "Ludo",
    "category": "Board Games",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "BRACKET_WINNER_ONLY",
    "subUnitType": "NONE"
  },
  "uno": {
    "id": "uno",
    "name": "Uno",
    "category": "Card Games",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  },
  "monopoly": {
    "id": "monopoly",
    "name": "Monopoly",
    "category": "Board Games",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "BRACKET_WINNER_ONLY",
    "subUnitType": "NONE"
  },
  "scrabble": {
    "id": "scrabble",
    "name": "Scrabble",
    "category": "Board Games",
    "supportsBestOf": false,
    "supportsDraws": false,
    "defaultMatchFormat": "Single Match",
    "allowedMatchFormats": [
      "Single Match"
    ],
    "scoreRule": "NUMERIC_SCORE",
    "subUnitType": "NONE"
  }
};

/**
 * Authoritative canonical game aliases derived from KNOWN_GAME_ALIASES.
 * Normalized query string -> Canonical game ID
 */
export const CANONICAL_GAME_ALIASES: Record<string, string> = {
  "soccer": "football",
  "association football": "football",
  "ping pong": "tabletennis",
  "pool": "8ballpool",
  "8 ball pool": "8ballpool",
  "snooker": "snooker",
  "lawn tennis": "tennis",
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
  "teamfight tactics": "tft",
  "team fight tactics": "tft",
  "tft": "tft",
  "ludo king": "ludo"
};

/**
 * Normalizes game/sport name query to locate matches against canonical catalog and aliases.
 * Strictly mirrors frontend normalizeGameName in src/utils/gameRules.ts.
 */
export function normalizeCanonicalGameName(name: string): string {
  if (!name) return '';
  const clean = name.toLowerCase().trim().replace(/[-_:]/g, ' ').replace(/\s+/g, ' ');
  if (CANONICAL_GAME_ALIASES[clean]) {
    return CANONICAL_GAME_ALIASES[clean];
  }
  return clean;
}

/**
 * Authoritative pure resolver that returns the canonical rule for a recognized game
 * and clearly identifies an unrecognized title as custom.
 */
export function resolveCanonicalGameRule(
  gameTitle: string | undefined | null
): ResolvedCanonicalGameRule {
  const rawTitle = (gameTitle || '').trim();
  if (!rawTitle) {
    return {
      name: 'Custom Competition',
      category: 'Sports',
      supportsBestOf: true,
      supportsDraws: false,
      defaultMatchFormat: 'BO3',
      allowedMatchFormats: ['Single Match', 'BO1', 'BO3', 'BO5', 'BO7'],
      scoreRule: 'NUMERIC_SCORE',
      subUnitType: 'GAME',
      isCustom: true,
    };
  }

  const normalized = normalizeCanonicalGameName(rawTitle);

  // Exact lookup: ID match, Name match, or Normalized alias match
  const found = Object.values(CANONICAL_CATALOG_GAMES).find((g) => {
    if (g.id.toLowerCase() === rawTitle.toLowerCase()) return true;
    if (g.name.toLowerCase() === rawTitle.toLowerCase()) return true;
    if (g.id.toLowerCase() === normalized) return true;
    const normCatalog = normalizeCanonicalGameName(g.name);
    return normCatalog === normalized;
  });

  if (found) {
    return {
      id: found.id,
      name: found.name,
      category: found.category,
      supportsBestOf: found.supportsBestOf,
      supportsDraws: Boolean(found.supportsDraws),
      defaultMatchFormat: found.defaultMatchFormat,
      allowedMatchFormats: found.allowedMatchFormats,
      scoreRule: found.scoreRule,
      subUnitType: found.subUnitType || 'NONE',
      isCustom: false,
    };
  }

  // Custom / Uncataloged competition
  return {
    id: rawTitle.toLowerCase().replace(/\s+/g, '-'),
    name: rawTitle,
    category: 'Custom',
    supportsBestOf: true,
    supportsDraws: false,
    defaultMatchFormat: 'BO3',
    allowedMatchFormats: ['Single Match', 'BO1', 'BO3', 'BO5', 'BO7'],
    scoreRule: 'NUMERIC_SCORE',
    subUnitType: 'GAME',
    isCustom: true,
  };
}

/**
 * Alias for resolveCanonicalGameRule for compatibility.
 */
export const resolveBackendGameRule = resolveCanonicalGameRule;
