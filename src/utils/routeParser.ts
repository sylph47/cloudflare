export interface ParsedRouteInfo {
  identifier: string | null;
  type: 'tournament' | 'tournaments' | 'team' | 'player' | 'organizer' | null;
  isHub: boolean;
  isSpectator: boolean;
  rawPath: string;
}

/**
 * Robust, synchronous URL route parser.
 * Inspects pathname, query parameters, and hash fragments to extract entity identifiers.
 */
export function parseAppRouteFromUrl(): ParsedRouteInfo {
  if (typeof window === "undefined") {
    return { identifier: null, type: null, isHub: false, isSpectator: false, rawPath: "" };
  }

  const pathname = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash;
  const isSpectator = params.get("mode") === "spectator" || params.get("spectate") === "true";

  // Dedicated tournaments directory route: matches /tournaments and /tournaments/
  if (
    pathname === "/tournaments" ||
    pathname === "/tournaments/" ||
    hash === "#/tournaments" ||
    hash === "#/tournaments/" ||
    params.get("view") === "tournaments"
  ) {
    return {
      identifier: null,
      type: 'tournaments',
      isHub: false,
      isSpectator,
      rawPath: pathname,
    };
  }

  // Tournament routes: matches /tournaments/:id and /tournament/:id
  if (pathname.startsWith("/tournaments/")) {
    const raw = pathname.replace(/^\/tournaments\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'tournament',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (pathname.startsWith("/tournament/")) {
    const raw = pathname.replace(/^\/tournament\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'tournament',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  // Team routes: matches /teams/:id, /team/:id, and /invite/team/:id
  if (pathname.startsWith("/teams/")) {
    const raw = pathname.replace(/^\/teams\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'team',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (pathname.startsWith("/team/")) {
    const raw = pathname.replace(/^\/team\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'team',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (pathname.startsWith("/invite/team/")) {
    const raw = pathname.replace(/^\/invite\/team\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'team',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  // Player routes: matches /players/:id and /player/:id
  if (pathname.startsWith("/players/")) {
    const raw = pathname.replace(/^\/players\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'player',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (pathname.startsWith("/player/")) {
    const raw = pathname.replace(/^\/player\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'player',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  // Organizer routes: matches /organizers/:id and /organizer/:id
  if (pathname.startsWith("/organizers/")) {
    const raw = pathname.replace(/^\/organizers\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'organizer',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (pathname.startsWith("/organizer/")) {
    const raw = pathname.replace(/^\/organizer\//, "").split("/")[0].split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'organizer',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  // Legacy query parameters & hash fragments
  const playerQueryId = params.get("player") || params.get("playerId");
  if (playerQueryId) {
    return {
      identifier: decodeURIComponent(playerQueryId),
      type: 'player',
      isHub: false,
      isSpectator,
      rawPath: pathname,
    };
  }

  const tId = params.get("tournamentId") || params.get("t");
  if (tId) {
    return {
      identifier: decodeURIComponent(tId),
      type: 'tournament',
      isHub: false,
      isSpectator,
      rawPath: pathname,
    };
  }

  if (hash.startsWith("#/players/") || hash.startsWith("#/player/")) {
    const raw = hash.replace(/^#\/players?\//, "").split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'player',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (hash.startsWith("#/tournament/")) {
    const raw = hash.replace("#/tournament/", "").split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'tournament',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (hash.startsWith("#/tournaments/")) {
    const raw = hash.replace("#/tournaments/", "").split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'tournament',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  if (hash.startsWith("#tournament-")) {
    const raw = hash.replace("#tournament-", "").split("?")[0];
    if (raw) {
      return {
        identifier: decodeURIComponent(raw),
        type: 'tournament',
        isHub: false,
        isSpectator,
        rawPath: pathname,
      };
    }
  }

  const isHub = pathname === "/" || pathname === "" || params.get("view") === "hub" || hash === "#hub";
  return {
    identifier: null,
    type: null,
    isHub,
    isSpectator,
    rawPath: pathname,
  };
}
