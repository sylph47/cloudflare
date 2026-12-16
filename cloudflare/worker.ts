export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  CACHE: KVNamespace;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function normalizeGameName(value: string): string {
  return value.toLowerCase().trim().replace(/[-_:]/g, " ").replace(/\\s+/g, " ");
}

interface GameRow {
  id: string;
  name: string;
  active: number;
  sortOrder: number;
  category: string;
  secondaryCategories: string | string[] | null;
  playerType: string;
  defaultTeamSize: number | null;
  minTeamSize: number | null;
  defaultSubstituteLimit: number | null;
  supportsTeams: number;
  minParticipants: number | null;
  maxParticipants: number | null;
  icon: string | null;
  supportsBestOf: number;
  supportsDraws: number | null;
  defaultMatchFormat: string | null;
  allowedMatchFormats: string | string[] | null;
  supportedFormats: string | string[] | null;
  scoreRule: string | null;
  subUnitType: string | null;
  resultEntryType: string | null;
  arenaType: string | null;
  platform: string | null;
}

async function mapGame(env: Env, row: GameRow) {
  const [modes, aliases] = await Promise.all([
    env.DB.prepare(
      'SELECT "name", "playersPerEntry", "teamBased" FROM "GameCompetitionMode" WHERE "gameId" = ? ORDER BY "sortOrder" ASC',
    ).bind(row.id).all<{ name: string; playersPerEntry: number; teamBased: number }>(),
    env.DB.prepare(
      'SELECT "alias" FROM "GameAlias" WHERE "gameId" = ? ORDER BY "alias" ASC',
    ).bind(row.id).all<{ alias: string }>(),
  ]);

  const supportsBestOf = Boolean(row.supportsBestOf);
  const allowed = parseJsonArray(row.allowedMatchFormats);
  return {
    id: row.id,
    name: row.name,
    active: Boolean(row.active),
    sortOrder: row.sortOrder ?? 0,
    category: row.category,
    secondaryCategories: parseJsonArray(row.secondaryCategories),
    playerType: row.playerType,
    defaultTeamSize: row.defaultTeamSize ?? null,
    minTeamSize: row.minTeamSize ?? null,
    defaultSubstituteLimit: row.defaultSubstituteLimit ?? 0,
    maxSubstitutes: row.defaultSubstituteLimit ?? 0,
    supportsTeams: Boolean(row.supportsTeams),
    competitionModes: (modes.results ?? []).map((mode) => ({
      name: mode.name,
      playersPerEntry: mode.playersPerEntry,
      teamBased: Boolean(mode.teamBased),
    })),
    supportedFormats: parseJsonArray(row.supportedFormats),
    minParticipants: row.minParticipants ?? 4,
    maxParticipants: row.maxParticipants ?? 64,
    icon: row.icon || "Gamepad2",
    supportsBestOf,
    supportsDraws: Boolean(row.supportsDraws),
    defaultMatchFormat: supportsBestOf ? row.defaultMatchFormat || "BO3" : "Single Match",
    allowedMatchFormats: allowed.length ? allowed : supportsBestOf
      ? ["Single Match", "BO1", "BO3", "BO5"]
      : ["Single Match"],
    scoreRule: row.scoreRule || "NUMERIC_SCORE",
    subUnitType: row.subUnitType || "GAME",
    resultEntryType: row.resultEntryType || row.scoreRule || "NUMERIC_SCORE",
    arenaType: row.arenaType ?? null,
    platform: row.platform ?? null,
    aliases: (aliases.results ?? []).map((alias) => alias.alias),
  };
}

async function listGames(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const category = url.searchParams.get("category")?.trim().toLowerCase() ?? "";
  const includeInactive = url.searchParams.get("includeInactive") === "true";
  const rows = await env.DB.prepare(
    `SELECT * FROM "Game" ${includeInactive ? "" : 'WHERE "active" = 1'} ORDER BY "sortOrder" ASC`,
  ).all<GameRow>();

  const mapped = await Promise.all((rows.results ?? []).map((row) => mapGame(env, row)));
  const games = category
    ? mapped.filter((game) =>
        game.category.toLowerCase() === category ||
        game.secondaryCategories.some((item) => item.toLowerCase() === category),
      )
    : mapped;
  const aliases: Record<string, string> = {};
  for (const game of games) for (const alias of game.aliases) aliases[alias] = game.id;
  return json({ games, aliases, total: games.length });
}

async function getGame(idOrAlias: string, env: Env): Promise<Response> {
  const raw = decodeURIComponent(idOrAlias).trim();
  if (!raw) return json({ statusCode: 404, message: "Game not found in catalog." }, 404);
  const normalized = normalizeGameName(raw);
  const alias = await env.DB.prepare(
    'SELECT "gameId" FROM "GameAlias" WHERE lower("alias") = ? LIMIT 1',
  ).bind(normalized).first<{ gameId: string }>();

  let row: GameRow | null = null;
  if (alias?.gameId) {
    row = await env.DB.prepare('SELECT * FROM "Game" WHERE "id" = ? AND "active" = 1')
      .bind(alias.gameId).first<GameRow>();
  }
  if (!row) {
    row = await env.DB.prepare(
      'SELECT * FROM "Game" WHERE "active" = 1 AND (lower("id") = lower(?) OR lower("id") = lower(?) OR lower("name") = lower(?)) LIMIT 1',
    ).bind(raw, normalized, raw).first<GameRow>();
  }
  if (!row) {
    const all = await env.DB.prepare('SELECT * FROM "Game" WHERE "active" = 1 ORDER BY "sortOrder" ASC').all<GameRow>();
    row = (all.results ?? []).find((item) =>
      normalizeGameName(item.name) === normalized || item.id.toLowerCase() === normalized,
    ) ?? null;
  }
  if (!row) return json({ statusCode: 404, message: `Game "${raw}" not found in catalog.` }, 404);
  return json(await mapGame(env, row));
}

async function health(env: Env): Promise<Response> {
  try {
    const db = await env.DB.prepare(
      "SELECT version FROM _bractrac_schema ORDER BY version DESC LIMIT 1",
    ).first<{ version: number }>();
    return json({
      status: "ok",
      platform: "cloudflare-workers",
      database: "up",
      schemaVersion: db?.version ?? 0,
      storage: "r2-bound",
      cache: "kv-bound",
    });
  } catch (error) {
    return json({
      status: "degraded",
      platform: "cloudflare-workers",
      database: "down",
      error: error instanceof Error ? error.message : "D1 health check failed",
    }, 503);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\\/+$/, "") || "/";

    if (path === "/api/health" || path === "/api/v1/health") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      return health(env);
    }

    if (path === "/api/v1/games" || path === "/api/games") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      try {
        return await listGames(request, env);
      } catch {
        return json({ statusCode: 503, message: "Game catalog is unavailable." }, 503);
      }
    }

    const gameMatch = path.match(/^\\/api\\/(?:v1\\/)?games\\/([^/]+)$/);
    if (gameMatch) {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      try {
        return await getGame(gameMatch[1], env);
      } catch {
        return json({ statusCode: 503, message: "Game catalog is unavailable." }, 503);
      }
    }

    if (path.startsWith("/api/")) {
      return json({
        statusCode: 501,
        error: "API_ROUTE_NOT_MIGRATED",
        message: "This BracTrac API route has not yet been ported to Cloudflare Workers.",
        path,
      }, 501);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
