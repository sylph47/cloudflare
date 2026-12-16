export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  CACHE: KVNamespace;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function health(env: Env): Promise<Response> {
  try {
    const db = await env.DB.prepare("SELECT version FROM _bractrac_schema ORDER BY version DESC LIMIT 1").first<{version:number}>();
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

    if (url.pathname === "/api/health" || url.pathname === "/api/v1/health") {
      if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);
      return health(env);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({
        statusCode: 501,
        error: "API_ROUTE_NOT_MIGRATED",
        message: "This BracTrac API route has not yet been ported to Cloudflare Workers.",
        path: url.pathname,
      }, 501);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
