export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  CACHE: KVNamespace;
  JWT_SECRET?: string;
  FRONTEND_URL?: string;
  APP_BASE_URL?: string;
  BACKEND_PUBLIC_URL?: string;
  STEAM_OPENID_REALM?: string;
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
  TWITCH_CLIENT_ID?: string;
  TWITCH_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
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
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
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
  const match = authorization.match(/^Bearer\s+(.+)$/i);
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


async function getUnifiedPlayerIdentity(request: Request, env: Env): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (user instanceof Response) return user;
  const userId = String(user.id);
  let profile = await env.DB.prepare('SELECT * FROM "PlayerProfile" WHERE "userId" = ?').bind(userId).first<Record<string, unknown>>();
  if (!profile) {
    const now = new Date().toISOString();
    await env.DB.prepare('INSERT INTO "PlayerProfile" ("id","userId","displayName","avatar","favoriteGames","preferredPlatforms","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),userId,String(user.displayName || user.username || "BracTrac Player"),user.photoUrl ?? null,"[]","[]",now,now).run();
    profile = await env.DB.prepare('SELECT * FROM "PlayerProfile" WHERE "userId" = ?').bind(userId).first<Record<string, unknown>>();
  }
  if (!profile) return json({ statusCode: 500, message: "Unable to initialize player identity." },500);
  const [accounts, owned, memberships] = await Promise.all([
    env.DB.prepare('SELECT * FROM "ConnectedAccount" WHERE "playerProfileId" = ? ORDER BY "createdAt"').bind(profile.id).all<Record<string,unknown>>(),
    env.DB.prepare('SELECT * FROM "Team" WHERE "ownerPlayerProfileId" = ? AND "status" != ? ORDER BY "createdAt" DESC').bind(profile.id,"DISBANDED").all<Record<string,unknown>>(),
    env.DB.prepare('SELECT t.*, tm."role" AS "memberRole", tm."joinedAt" AS "memberJoinedAt" FROM "TeamMember" tm JOIN "Team" t ON t."id" = tm."teamId" WHERE tm."playerProfileId" = ? AND tm."status" = ? AND t."status" != ? ORDER BY t."createdAt" DESC').bind(profile.id,"ACCEPTED","DISBANDED").all<Record<string,unknown>>()
  ]);
  const teamMap = new Map<string,Record<string,unknown>>();
  for (const team of [...(owned.results ?? []),...(memberships.results ?? [])]) teamMap.set(String(team.id),team);
  const teamIds = Array.from(teamMap.keys());
  const rosterRows = teamIds.length ? await env.DB.prepare(
    'SELECT tm."teamId", tm."playerProfileId", tm."role", tm."joinedAt", pp."displayName", pp."avatar", u."username", u."photoUrl" FROM "TeamMember" tm JOIN "PlayerProfile" pp ON pp."id" = tm."playerProfileId" JOIN "User" u ON u."id" = pp."userId" WHERE tm."status" = ? AND tm."teamId" IN (' + teamIds.map(() => '?').join(',') + ') ORDER BY tm."createdAt" ASC'
  ).bind("ACCEPTED",...teamIds).all<Record<string,unknown>>() : {results:[] as Record<string,unknown>[]};
  const rosterByTeam = new Map<string,Record<string,unknown>[]>();
  for (const member of rosterRows.results ?? []) {
    const key = String(member.teamId); const list = rosterByTeam.get(key) ?? [];
    list.push({playerId:member.playerProfileId,displayName:member.displayName || "Player",username:member.username || null,avatar:member.avatar || member.photoUrl || null,role:member.role,joinedAt:member.joinedAt || null});
    rosterByTeam.set(key,list);
  }
  const activeTeams = Array.from(teamMap.values()).map(team => {
    const roster = rosterByTeam.get(String(team.id)) ?? [];
    return {teamId:team.id,name:team.name,tag:team.tag,logo:team.logo ?? null,description:team.description ?? null,status:team.status,role:team.memberRole || (team.ownerPlayerProfileId === profile!.id ? "CAPTAIN" : "PLAYER"),joinedAt:team.memberJoinedAt || team.createdAt || null,memberCount:roster.length,roster};
  });
  const byProvider = new Map((accounts.results ?? []).map(row => [String(row.provider),row]));
  const providers: Record<string,unknown> = {};
  const linked: Record<string,unknown>[] = [];
  for (const provider of ["DISCORD","STEAM","TWITCH","GOOGLE"]) {
    const row = byProvider.get(provider);
    const configured = provider === "DISCORD" ? Boolean(env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET) : provider === "STEAM" ? Boolean(env.STEAM_OPENID_REALM || env.BACKEND_PUBLIC_URL) : provider === "TWITCH" ? Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET) : Boolean(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET);
    const item = row ? {provider,connected:true,externalUserId:row.externalUserId,username:row.externalUsername ?? null,displayName:row.externalDisplayName ?? null,avatarUrl:row.externalAvatarUrl ?? null,verifiedAt:row.verifiedAt ?? row.createdAt ?? null,configured} : {provider,connected:false,externalUserId:null,username:null,displayName:null,avatarUrl:null,verifiedAt:null,configured};
    providers[provider]=item; if(row) linked.push(item);
  }
  const slug = String(user.username || profile.id);
  const canonicalUrl = (env.FRONTEND_URL || env.APP_BASE_URL || "http://localhost:3000").replace(/\\/+$/,"") + "/players/" + slug;
  return json({identity:{playerId:profile.id,userId,avatar:profile.avatar || user.photoUrl || null,displayName:profile.displayName || user.displayName,username:user.username || null,accountStatus:user.status,isVerified:Boolean(profile.isVerified),isEmailVerified:Boolean(user.isEmailVerified),visibility:profile.visibility || "PUBLIC",country:profile.country ?? null,state:profile.state ?? null,city:profile.city ?? null,bio:profile.bio ?? null,preferredPlatforms:parseJsonArray(profile.preferredPlatforms),slug,canonicalUrl,shareUrl:canonicalUrl,createdAt:profile.createdAt,updatedAt:profile.updatedAt},connectedAccounts:{linked,providers},gamesPlayed:[],teams:{isIndependentCompetitor:activeTeams.length===0,competitorStatus:activeTeams.length===0?"INDEPENDENT_COMPETITOR":"TEAM_ROSTER",activeTeams,primaryTeam:activeTeams[0] || null},tournamentHistory:[]});
}

async function unlinkConnectedAccount(request: Request, env: Env, providerParam: string): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (user instanceof Response) return user;
  const provider = String(providerParam || "").trim().toUpperCase();
  if (!["DISCORD","STEAM","TWITCH","GOOGLE"].includes(provider)) {
    return json({ statusCode: 400, message: 'Unsupported connection provider "' + providerParam + '". Supported providers: discord, steam, twitch, google.' },400);
  }
  const profile = await env.DB.prepare('SELECT "id" FROM "PlayerProfile" WHERE "userId" = ? LIMIT 1').bind(user.id).first<{id:string}>();
  if (!profile) return json({ statusCode: 404, message: "Player profile not found." },404);
  const existing = await env.DB.prepare('SELECT "id" FROM "ConnectedAccount" WHERE "playerProfileId" = ? AND "provider" = ? LIMIT 1').bind(profile.id,provider).first<{id:string}>();
  if (!existing) return json({ statusCode: 404, message: "No linked " + provider + " account found for your profile." },404);
  await env.DB.prepare('DELETE FROM "ConnectedAccount" WHERE "playerProfileId" = ? AND "provider" = ?').bind(profile.id,provider).run();
  return json({ unlinked: true, provider });
}

async function listConnectedAccounts(request: Request, env: Env): Promise<Response> {
  const user = await getAuthenticatedUser(request,env);
  if (user instanceof Response) return user;
  const profile = await env.DB.prepare('SELECT "id" FROM "PlayerProfile" WHERE "userId" = ?').bind(user.id).first<{id:string}>();
  const rows = profile ? await env.DB.prepare('SELECT * FROM "ConnectedAccount" WHERE "playerProfileId" = ? ORDER BY "createdAt"').bind(profile.id).all<Record<string,unknown>>() : {results:[] as Record<string,unknown>[]};
  const map = new Map((rows.results ?? []).map(row => [String(row.provider),row]));
  const providers: Record<string,unknown> = {}; const linked: Record<string,unknown>[] = [];
  for (const provider of ["DISCORD","STEAM","TWITCH","GOOGLE"]) {
    const row=map.get(provider);
    const configured=provider==="DISCORD"?Boolean(env.DISCORD_CLIENT_ID&&env.DISCORD_CLIENT_SECRET):provider==="STEAM"?Boolean(env.STEAM_OPENID_REALM||env.BACKEND_PUBLIC_URL):provider==="TWITCH"?Boolean(env.TWITCH_CLIENT_ID&&env.TWITCH_CLIENT_SECRET):Boolean(env.GOOGLE_OAUTH_CLIENT_ID&&env.GOOGLE_OAUTH_CLIENT_SECRET);
    const item=row?{provider,connected:true,externalUserId:row.externalUserId,username:row.externalUsername??null,displayName:row.externalDisplayName??null,avatarUrl:row.externalAvatarUrl??null,verifiedAt:row.verifiedAt??row.createdAt??null,configured}:{provider,connected:false,externalUserId:null,username:null,displayName:null,avatarUrl:null,verifiedAt:null,configured};
    providers[provider]=item;if(row)linked.push(item);
  }
  return json({linked,providers});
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


type JsonRecord = Record<string, unknown>;

async function readBody(request: Request): Promise<JsonRecord | Response> {
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return json({ statusCode: 400, message: "Request body must be a JSON object." }, 400);
    }
    return value as JsonRecord;
  } catch {
    return json({ statusCode: 400, message: "Invalid JSON request body." }, 400);
  }
}

function cleanOptionalString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "string" ? value.trim() || null : undefined;
}

function validAvatar(value: unknown): string | null | Response {
  const avatar = cleanOptionalString(value);
  if (avatar === undefined || avatar === null) return avatar ?? null;
  if (avatar.length > 2048) return json({ statusCode: 400, message: "Avatar URL must be 2048 characters or fewer." }, 400);
  try {
    const parsed = new URL(avatar);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return json({ statusCode: 400, message: "Avatar URL must use https:// or http://." }, 400);
    }
    return parsed.toString();
  } catch {
    return json({ statusCode: 400, message: "Invalid avatar URL format." }, 400);
  }
}

async function profileWrite(request: Request, env: Env, kind: "player" | "organizer" | "official", update: boolean): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (user instanceof Response) return user;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const userId = String(user.id);
  const table = kind === "player" ? "PlayerProfile" : kind === "organizer" ? "OrganizerProfile" : "OfficialProfile";
  const existing = await env.DB.prepare(`SELECT * FROM "${table}" WHERE "userId" = ? LIMIT 1`).bind(userId).first<Record<string, unknown>>();
  if (update && !existing) return json({ statusCode: 404, message: `${kind[0].toUpperCase() + kind.slice(1)} profile does not exist. Please create one first.` }, 404);
  if (!update && existing) return json({ statusCode: 409, message: `${kind[0].toUpperCase() + kind.slice(1)} profile already exists for this user` }, 409);

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  if (kind === "player") {
    if (!update && (typeof body.displayName !== "string" || !body.displayName.trim())) return json({ statusCode: 400, message: "displayName is required." }, 400);
    let avatar: string | null | undefined;
    if (body.avatar !== undefined) {
      const result = validAvatar(body.avatar);
      if (result instanceof Response) return result;
      avatar = result;
    }
    const fields = ["displayName", "avatar", "country", "state", "city", "bio", "favoriteGames", "preferredPlatforms", "visibility"] as const;
    const values: Record<string, unknown> = {};
    for (const field of fields) {
      if (field === "avatar") { if (avatar !== undefined) values.avatar = avatar; continue; }
      if (body[field] !== undefined) values[field] = body[field];
    }
    if (!update) {
      values.avatar ??= null; values.country ??= null; values.state ??= null; values.city ??= null; values.bio ??= null;
      values.favoriteGames ??= []; values.preferredPlatforms ??= []; values.visibility ??= "PUBLIC";
      if (!Array.isArray(values.favoriteGames) || !values.favoriteGames.every((v) => typeof v === "string")) return json({ statusCode: 400, message: "favoriteGames must be an array of strings." }, 400);
      if (!Array.isArray(values.preferredPlatforms) || !values.preferredPlatforms.every((v) => typeof v === "string")) return json({ statusCode: 400, message: "preferredPlatforms must be an array of strings." }, 400);
      if (!["PUBLIC", "PRIVATE"].includes(String(values.visibility))) return json({ statusCode: 400, message: "Invalid profile visibility." }, 400);
      await env.DB.prepare(`INSERT INTO "PlayerProfile" ("id","userId","displayName","avatar","country","state","city","bio","favoriteGames","preferredPlatforms","visibility","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(id,userId,values.displayName,values.avatar,values.country,values.state,values.city,values.bio,JSON.stringify(values.favoriteGames),JSON.stringify(values.preferredPlatforms),values.visibility,now,now).run();
    } else {
      const merged = { ...existing, ...values };
      if (merged.favoriteGames !== undefined && !Array.isArray(merged.favoriteGames)) return json({ statusCode: 400, message: "favoriteGames must be an array." }, 400);
      if (merged.preferredPlatforms !== undefined && !Array.isArray(merged.preferredPlatforms)) return json({ statusCode: 400, message: "preferredPlatforms must be an array." }, 400);
      const allowed = Object.keys(values).filter((key) => fields.includes(key as typeof fields[number]));
      if (allowed.length) {
        const sets = allowed.map((key) => `"${key}" = ?`).join(", ");
        const binds = allowed.map((key) => Array.isArray(values[key]) ? JSON.stringify(values[key]) : values[key]);
        await env.DB.prepare(`UPDATE "PlayerProfile" SET ${sets}, "updatedAt" = ? WHERE "userId" = ?`).bind(...binds,now,userId).run();
      }
    }
    if (body.avatar !== undefined) await env.DB.prepare('UPDATE "User" SET "photoUrl" = ?, "updatedAt" = ? WHERE "id" = ?').bind(avatar ?? null,now,userId).run();
  } else if (kind === "organizer") {
    if (!update && (typeof body.organizationName !== "string" || !body.organizationName.trim())) return json({ statusCode: 400, message: "organizationName is required." }, 400);
    const fields = ["organizationName","organizationLogo","website","description"];
    const values = fields.filter((key) => body[key] !== undefined);
    if (!update) {
      await env.DB.prepare('INSERT INTO "OrganizerProfile" ("id","userId","organizationName","organizationLogo","website","description","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?)')
        .bind(id,userId,String(body.organizationName).trim(),cleanOptionalString(body.organizationLogo) ?? null,cleanOptionalString(body.website) ?? null,cleanOptionalString(body.description) ?? null,now,now).run();
      await env.DB.prepare('UPDATE "User" SET "role" = CASE WHEN "role" = \'PLAYER\' THEN \'ORGANIZER\' ELSE "role" END, "updatedAt" = ? WHERE "id" = ?').bind(now,userId).run();
    } else if (values.length) {
      const sets = values.map((key) => `"${key}" = ?`).join(", ");
      await env.DB.prepare(`UPDATE "OrganizerProfile" SET ${sets}, "updatedAt" = ? WHERE "userId" = ?`)
        .bind(...values.map((key) => cleanOptionalString(body[key])),now,userId).run();
    }
  } else {
    const fields = ["certification","experience","bio"];
    const values = fields.filter((key) => body[key] !== undefined);
    if (!update) {
      await env.DB.prepare('INSERT INTO "OfficialProfile" ("id","userId","certification","experience","bio","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?)')
        .bind(id,userId,cleanOptionalString(body.certification) ?? null,cleanOptionalString(body.experience) ?? null,cleanOptionalString(body.bio) ?? null,now,now).run();
    } else if (values.length) {
      const sets = values.map((key) => `"${key}" = ?`).join(", ");
      await env.DB.prepare(`UPDATE "OfficialProfile" SET ${sets}, "updatedAt" = ? WHERE "userId" = ?`)
        .bind(...values.map((key) => cleanOptionalString(body[key])),now,userId).run();
    }
  }
  const saved = await env.DB.prepare(`SELECT * FROM "${table}" WHERE "userId" = ? LIMIT 1`).bind(userId).first<Record<string, unknown>>();
  if (kind === "player" && saved) {
    saved.favoriteGames = parseJsonArray(saved.favoriteGames);
    saved.preferredPlatforms = parseJsonArray(saved.preferredPlatforms);
  }
  return json(saved, update ? 200 : 201);
}

async function getPublicProfile(env: Env, kind: "player" | "organizer", key: string): Promise<Response> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key);
  const table = kind === "player" ? "PlayerProfile" : "OrganizerProfile";
  const where = kind === "player"
    ? (isUuid ? 'p."id" = ? OR p."userId" = ?' : 'lower(u."username") = lower(?) OR lower(u."bcid") = lower(?)')
    : (isUuid ? 'p."id" = ? OR p."userId" = ?' : 'lower(p."organizationName") = lower(?)');
  const binds = isUuid ? [key,key] : kind === "player" ? [key,key] : [key];
  const row = await env.DB.prepare(`SELECT p.*, u."id" AS "publicUserId", u."displayName" AS "userDisplayName", u."username", u."bcid", u."photoUrl", u."status" FROM "${table}" p JOIN "User" u ON u."id" = p."userId" WHERE ${where} LIMIT 1`).bind(...binds).first<Record<string, unknown>>();
  if (!row) return json({ statusCode: 404, message: `${kind[0].toUpperCase()+kind.slice(1)} profile not found.` },404);
  if (kind === "player") {
    const isPublic = row.visibility === "PUBLIC";
    row.favoriteGames = isPublic ? parseJsonArray(row.favoriteGames) : [];
    row.preferredPlatforms = isPublic ? parseJsonArray(row.preferredPlatforms) : [];
    for (const field of ["country","state","city","bio"]) if (!isPublic) row[field] = null;
    row.user = { id: row.publicUserId, displayName: row.displayName || row.userDisplayName, username: row.username, ...(isPublic ? { bcid: row.bcid } : {}), photoUrl: row.photoUrl, status: row.status };
  } else {
    row.user = { id: row.publicUserId, displayName: row.userDisplayName, photoUrl: row.photoUrl };
  }
  delete row.publicUserId; delete row.userDisplayName; delete row.username; delete row.bcid; delete row.photoUrl; delete row.status;
  const base = env.FRONTEND_URL || env.APP_BASE_URL || "http://localhost:3000";
  const slug = kind === "player" ? String(row.username || row.id) : String(row.organizationName).toLowerCase().replace(/\s+/g,"-");
  const canonicalUrl = `${base.replace(/\/+$/,"")}/${kind === "player" ? "players" : "organizers"}/${slug}`;
  return json({ ...row, slug, canonicalUrl, shareUrl: canonicalUrl });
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


    const profileRoute = path.match(/^\/api\/(?:v1\/)?profile\/(player|organizer|official)(?:\/(me|public\/([^/]+)))?$/);
    if (profileRoute) {
      const kind = profileRoute[1] as "player" | "organizer" | "official";
      const suffix = profileRoute[2] || "";
      if (suffix.startsWith("public/")) {
        if (request.method !== "GET" || kind === "official") return json({ message: "Method not allowed" }, 405);
        try { return await getPublicProfile(env, kind, profileRoute[3]); }
        catch { return json({ statusCode: 503, message: "Public profile service is unavailable." }, 503); }
      }
      if (suffix === "me") {
        if (request.method !== "GET" || kind !== "player") return json({ message: "Method not allowed" }, 405);
        try { return await getUnifiedPlayerIdentity(request, env); } catch { return json({ statusCode: 503, message: "Unified player identity service is unavailable." }, 503); }
      }
      if (request.method !== "POST" && request.method !== "PUT") return json({ message: "Method not allowed" }, 405);
      try { return await profileWrite(request, env, kind, request.method === "PUT"); }
      catch { return json({ statusCode: 503, message: "Profile service is unavailable." }, 503); }
    }

    const unlinkMatch = path.match(/^\/api\/(?:v1\/)?profile\/player\/connections\/([^/]+)$/);
    if (unlinkMatch) {
      if (request.method !== "DELETE") return json({ message: "Method not allowed" },405);
      try { return await unlinkConnectedAccount(request,env,decodeURIComponent(unlinkMatch[1])); }
      catch { return json({ statusCode: 503, message: "Connected account service is unavailable." },503); }
    }

    if (path === "/api/v1/profile/player/connections" || path === "/api/profile/player/connections") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      try { return await listConnectedAccounts(request, env); } catch { return json({ statusCode: 503, message: "Connected accounts are unavailable." }, 503); }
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
