# BracTrac Cloudflare migration

## Runtime foundation

- React/Vite assets are served by a Cloudflare Worker.
- API requests are routed through the Worker at the same origin.
- D1, R2 and KV bindings are declared in `wrangler.jsonc`.
- `GET /api/health` and `GET /api/v1/health` verify the D1 binding and migration ledger.
- Unported API routes return an explicit `501 API_ROUTE_NOT_MIGRATED`; they are not forwarded to the old backend.

## Current migration status

The Worker foundation and translated D1 schema are in progress. The game catalog read endpoints are implemented. Native authentication storage has been added, including OTP records and a rebuilt User table definition that permits Firebase-independent accounts.

**The D1 migrations have not yet been applied to a real Cloudflare database.** The User table rebuild and all foreign-key relationships must pass the clean local D1 migration workflow before the schema is considered validated. The Worker API is not yet feature-complete, and the existing NestJS backend must remain available as the reference implementation until route and business-rule parity is established.

## Validation

The GitHub Actions workflow `.github/workflows/cloudflare-validation.yml` applies every migration to a clean local D1 database, builds the frontend, and runs a Wrangler Worker dry-run bundle validation. A successful workflow is a prerequisite for treating the translated schema and Worker bundle as syntactically validated. It does not replace live Cloudflare integration or end-to-end parity testing.

## Required Cloudflare resources

Create a D1 database named `bractrac`, an R2 bucket named `bractrac-media`, and a KV namespace. Replace the placeholder D1 and KV IDs in `wrangler.jsonc` with the IDs from the Cloudflare dashboard before deployment.

## Migration sequence

1. Translate the complete Prisma schema and historical migrations to D1-compatible SQLite, preserving constraints, indexes, defaults, relations and business invariants.
2. Port native authentication using compatible password verification, Web Crypto JWT signing and verification, secure OTP storage, and Resend email delivery. Do not enable auth routes until these are tested against existing contracts.
3. Port player, organizer and official profiles plus the existing Discord, Steam, Twitch and Google OAuth/OpenID linking flows with their state, nonce, PKCE, signature and redirect validation.
4. Port tournament, registration, team, bracket, match, scoring, dispute, official, scheduling, notification, audit, statistics, API-key and webhook routes while preserving the existing `/api/v1` contract.
5. Move media upload and deletion to R2 with authenticated ownership checks.
6. Point the frontend API client at same-origin `/api/v1`.
7. Add parity tests for existing domain rules before removing the NestJS, Prisma, PostgreSQL and Redis runtime dependencies.

Firebase project configuration has been removed from this clone. API-backed compatibility adapters and Firebase dependencies must only be removed after all remaining call sites are migrated and verified.
