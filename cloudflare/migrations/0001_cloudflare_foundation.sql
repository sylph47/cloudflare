-- BracTrac Cloudflare foundation.
-- Domain tables are added in subsequent migrations after translating the
-- complete Prisma schema and migration history to SQLite/D1 semantics.
CREATE TABLE IF NOT EXISTS _bractrac_schema (
  version INTEGER PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT OR IGNORE INTO _bractrac_schema (version, name)
VALUES (1, 'cloudflare_foundation');
