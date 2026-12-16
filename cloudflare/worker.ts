export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  CACHE: KVNamespace;
  JWT_SECRET?: string;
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
  return value.toLowerCase().trim().replace(/[-_:]/g, " ").replace(/\s+/g, " ");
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

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}

interface NativeTokenPayload {
  sub: string;
  email: string;
  role: string;
  bcid?: string | null;
  username?: string;
  exp?: number;
  iat?: number;
}

async function verifyNativeJwt(token: string, secret: string): Promise<NativeTokenPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0]))) as { alg?: string; typ?: string };
    if (header.alg !== "HS256") return null;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1]))) as NativeTokenPayload;
    if (!payload.sub || !payload.email || !payload.role) return null;
    if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function getAuthenticatedUser(request: Request, env: Env): Promise<Record<string, unknown> | Response> {
  if (!env.JWT_SECRET) {
    return json({ statusCode: 503, message: "Authentication is not configured on this deployment." }, 503);
  }
  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\\s+(.+)$/i);
  if (!match) return json({ statusCode: 401, message: "Authentication required." }, 401);
  const payload = await verifyNativeJwt(match[1], env.JWT_SECRET);
  if (!payload) return json({ statusCode: 401, message: "Invalid or expired access token." }, 401);

  const user = await env.DB.prepare(
    `SELECT "id", "bcid", "username", "email", "displayName", "photoUrl", "phoneNumber",
            "role", "status", "isEmailVerified", "createdAt", "updatedAt", "lastLoginAt"
       FROM "User" WHERE "id" = ? LIMIT 1`,
  ).bind(payload.sub).first<Record<string, unknown>>();
  if (!user || user.status !== "ACTIVE") {
    return json({ statusCode: 401, message: "Authenticated user account is unavailable." }, 401);
  }
  return {
    ...user,
    isEmailVerified: Boolean(user.isEmailVerified),
  };
}

async function getMyProfiles(request: Request, env: Env): Promise<Response> {
  const authenticated = await getAuthenticatedUser(request, env);
  if (authenticated instanceof Response) return authenticated;
  const userId = String(authenticated.id);
  const [player, organizer, official] = await Promise.all([
    env.DB.prepare('SELECT * FROM "PlayerProfile" WHERE "userId" = ? LIMIT 1')
      .bind(userId).first<Record<string, unknown>>(),
    env.DB.prepare('SELECT * FROM "OrganizerProfile" WHERE "userId" = ? LIMIT 1')
      .bind(userId).first<Record<string, unknown>>(),
    env.DB.prepare('SELECT * FROM "OfficialProfile" WHERE "userId" = ? LIMIT 1')
      .bind(userId).first<Record<string, unknown>>(),
  ]);
  return json({ player: player ?? null, organizer: organizer ?? null, official: official ?? null });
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
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/api/health" || path === "/api/v1/health") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      return health(env);
    }

    if (path === "/api/v1/profile/me" || path === "/api/profile/me") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      try {
        return await getMyProfiles(request, env);
      } catch {
        return json({ statusCode: 503, message: "Profile service is unavailable." }, 503);
      }
    }

    if (path === "/api/v1/auth/me" || path === "/api/auth/me") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      try {
        const user = await getAuthenticatedUser(request, env);
        return user instanceof Response ? user : json(user);
      } catch {
        return json({ statusCode: 503, message: "Authentication service is unavailable." }, 503);
      }
    }

    if (path === "/api/v1/games" || path === "/api/games") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      try {
        return await listGames(request, env);
      } catch {
        return json({ statusCode: 503, message: "Game catalog is unavailable." }, 503);
      }
    }

    const gameMatch = path.match(/^\/api\/(?:v1\/)?games\/([^/]+)$/);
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
