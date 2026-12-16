# BracTrac Cloudflare migration

## Runtime foundation

- React/Vite assets are served by a Cloudflare Worker.
- API requests are routed through the Worker at the same origin.
- D1, R2 and KV bindings are declared in `wrangler.jsonc`.
- `GET /api/health` and `GET /api/v1/health` verify the D1 binding and migration ledger.

## Current status

This is the runtime foundation, not a completed API migration. Unported API routes return an explicit `501 API_ROUTE_NOT_MIGRATED`; they are not silently sent to the old Render/NestJS API.

The D1 migration currently contains only the migration ledger. Do not use this database for production tournament data until the complete Prisma schema and migration history have been translated to SQLite and verified.

## Required Cloudflare resources

Create a D1 database named `bractrac`, an R2 bucket named `bractrac-media`, and a KV namespace. Replace the placeholder D1 and KV IDs in `wrangler.jsonc` with the IDs from the Cloudflare dashboard.

## Migration sequence

1. Translate the complete Prisma schema and historical migrations to D1-compatible SQLite, preserving constraints, indexes, defaults, relations and business invariants.
2. Port authentication, profiles and connected-account flows to Workers using Web Crypto and secure secret bindings.
3. Port tournament, registration, team, bracket, match, scoring, dispute, official, scheduling, notification, audit, statistics, API-key and webhook routes while preserving the existing `/api/v1` contract.
4. Move media upload and deletion to R2 with authenticated ownership checks.
5. Point the frontend API client at same-origin `/api/v1`.
6. Add parity tests for existing domain rules before removing the NestJS, Prisma, PostgreSQL and Redis runtime dependencies.

Firebase project configuration has been removed from this clone. Existing API-backed compatibility adapters are retained until their call sites are migrated.
