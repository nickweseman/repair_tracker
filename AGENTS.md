# AGENTS.md

Vehicle Maintenance & Repair Tracker: a private multi-vehicle web application for tracking car
repairs, official manufacturer maintenance intervals, ongoing watch items, and fuel economy (2001
Chevrolet Cavalier 2.2L OHV and 2016 Chevrolet Equinox 2.4L DOHC). React + Vite + TypeScript
frontend on Cloudflare Pages, backed by Pages Functions and Cloudflare D1 (SQLite), protected by
Cloudflare Access.

Read `SPEC.md` before starting work. Follow `AGENTS-global.md` (located in `dev-backup-scripts`
outside this repo). One phase at a time; stop at each phase's "Done when" for owner sign-off.
`CLAUDE.md` is always the single line `@AGENTS.md`.

## Status (as of 2026-12-30)

- **Phase 0 (closed, `a5d00e6`):** Project scaffold on `master` (public repo `repair_tracker`),
  `SPEC.md`, D1 schema (`migrations/0001_initial.sql`), official 2001 Cavalier 2.2L OHV interval
  engine, Cloudflare Access JWT middleware, `/api/health`, `Build <7-char sha>` footer, and
  git-ignored `data/cavalier-import.json`.
- **Phase 1 (closed, `ed48d41`):** Full D1 CRUD API (`functions/api/` + `server/db.ts`), JSON
  import/export, interactive Maintenance Dashboard with inline odometer editor, City/Highway toggle,
  overdue/due-soon highlighting, and one-tap "Log Service" / "+ Log Repair" modal.
- **Phase 2 (closed, `6a9c8e6`):** 4-tab navigation (`Dashboard`, `Service History`,
  `Watch Items`, `Fuel / MPG`), searchable/filterable Service History with cost totals, full Watch
  Items manager (add/edit/resolve/delete), and Fuel / MPG tab with quick-add, EPA comparison, and
  SVG trend chart (`src/model/fuel.ts`).
- **Phase 3 + Multi-Vehicle Update (closed, `b02812c`):** Cloudflare D1 (`repair-tracker`),
  Cloudflare Pages (`repair-tracker`), custom domain + DNS CNAME, Cloudflare Access (One-Time PIN,
  owner-only policy, 1-month session), multi-vehicle header dropdown switcher, 2016 Chevrolet
  Equinox 2.4L official maintenance presets, v2 multi-vehicle JSON import/export, and both vehicles
  imported into production D1. Approved by owner 2026-12-27.
- **Phase 4 — Dual-Auth MCP Endpoint (deployed, awaiting owner client verification):** Streamable
  HTTP MCP server at `/mcp` (`POST` JSON-RPC 2.0, `GET` → 405 `Allow: POST`, `DELETE` → 204) with
  dual authentication: static bearer token (`MCP_TOKEN_HASH`, minted to clipboard via
  `npm run mint-token`) and OAuth 2.1 (RFC 9728/8414 metadata, rate-limited/capped RFC 7591 DCR,
  PKCE S256 required, CSRF-protected `/oauth/authorize` consent screen behind Cloudflare Access PIN,
  rotating SHA-256-hashed refresh tokens with family-wide reuse revocation in D1 `mcp_oauth_kv`).
  11 tools: 7 `cars:read` (`search_vehicles`, added 2027-01-01; `list_vehicles`, `get_maintenance_summary`, `list_service_history`,
  `list_watch_items`, `get_fuel_summary`, `list_maintenance_rules`) + 4 `cars:write`
  (`update_odometer`, `log_service_entry`, `upsert_watch_item`, `log_fuel_entry`).
- **`search_vehicles` (2027-01-01, requested by the owner):** one text query over every vehicle's service history, watch
  items, rules and all fuel fill-ups (`server/search.ts`). Returns `{query, count, results: [{id, type, title, date, status,
amount, text}]}`. The index site's `search_all` reads it as it is, so keep those field names.
- **UI Visual Polish (2026-12-27):** Added SVG favicon (`public/favicon.svg`), stroke icon set
  (`src/components/Icons.tsx`), dark slate-950 top header with custom car badge and vehicle
  switcher, dark Vehicle Instrument Card with `tabular-nums` odometer readout and 4 clickable KPI
  tiles, maintenance schedule interval progress bars, auto-scaled gradient SVG MPG trend chart,
  and backdrop-blurred modal with Escape-key close. Verified locally in headless Chromium at
  `http://localhost:8788` (both vehicles, all 4 tabs, modal, zero console errors; awaiting real
  Edge & iPad Safari check).
- **Automated D1 Migrations on Deploy (2026-12-30):** Wired migration-first build wrapper
  (`scripts/pages-build.mjs`) into `npm run build`. On Cloudflare Pages `master` builds
  (`CF_PAGES=1`, `CF_PAGES_BRANCH=master`), pending remote D1 migrations apply via
  `npx --yes wrangler@4 d1 migrations apply DB --remote --force` strictly before `typecheck` and
  `vite build`; missing credentials or migration errors abort the build before code deploys. No
  manual remote migration step remains. Production secrets `CLOUDFLARE_API_TOKEN` and
  `CLOUDFLARE_ACCOUNT_ID` added to Pages project `repair-tracker`.
- Tests: `npm test` 33/33 passing (`schedule.test.ts`, `access.test.ts`, `format.test.ts`,
  `db.test.ts`, `fuel.test.ts`, `mcp.test.ts`, `pages-build.test.ts`).

## Where work picks up next

Owner saves the newly minted static bearer token from clipboard into their password manager, tests
connecting an MCP client via static bearer token and/or OAuth 2.1 (e.g. Gemini custom MCP —
untested in Gemini until owner connects and confirms), and signs off on Phase 4.

## Cloudflare setup

Created 2026-12-27 via Cloudflare MCP (free plan):

- **Deploy path:** Push to `master` = full production deploy, including remote D1 migrations (no
  manual migration step). Cloudflare Pages runs `npm run build` (`scripts/pages-build.mjs`), which
  applies pending remote D1 migrations first when `CF_PAGES=1` and `CF_PAGES_BRANCH=master`, then
  runs `typecheck` and `vite build`; any migration failure aborts the build before code deploys.
- **Rollback:** Revert the commit on `master` and push (preferred), or roll back to a previous
  deployment in Cloudflare Pages (**Deployments → Rollback**). D1 migrations are forward-only; keep
  migrations additive/backward-compatible and use D1 Time Travel for emergency data recovery.
- D1 database `repair-tracker`; its UUID is in `wrangler.jsonc`. `0001_initial.sql` and
  `0002_mcp_oauth.sql` are applied remotely and recorded in `d1_migrations`, so automated deploys on
  `master` apply any new migrations cleanly from there.
- Pages project `repair-tracker`, Git integration: production branch `master`, build command
  `npm run build`, output `dist`, preview deployments off, fail closed (`fail_open: false`).
  Production binding: `DB`. Production variables/secrets: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`,
  `PUBLIC_URL`, `MCP_TOKEN_HASH`, `OAUTH_SIGNING_KEY`, `CLOUDFLARE_API_TOKEN`, and
  `CLOUDFLARE_ACCOUNT_ID`. Preview has no bindings or variables.
- Access apps (3-app dual-auth MCP layout):
  1. `"Repair Tracker"` (whole host, path blank): owner-only policy, One-Time PIN only, 1-month
     session (`730h`), covering `/`, `/api/*`, and `/oauth/authorize` (plus `pages.dev` and `*.`
     `pages.dev`).
  2. `"Repair Tracker MCP"` (`/mcp`): AI bypass policy; the server's own bearer/OAuth auth is the
     gate.
  3. `"Repair Tracker OAuth"` (`/.well-known/oauth-*`, `/oauth/token`, `/oauth/register`): AI
     bypass policy for OAuth machine discovery, DCR, and token exchange.
- **Instant OAuth revocation** (without affecting the static bearer token or web app): rotate
  `OAUTH_SIGNING_KEY` in Cloudflare Pages Production secrets and delete rows from `mcp_oauth_kv` in
  D1 (`DELETE FROM mcp_oauth_kv;`).
- **Rotating the static bearer token:** run `npm run mint-token` (copies plaintext to clipboard,
  prints only the PBKDF2 hash) and update `MCP_TOKEN_HASH` in Cloudflare Pages Production secrets.

## Layout

- `SPEC.md`: product spec, official 2001 Cavalier 2.2L OHV intervals, schema, and phased exit
  criteria.
- `migrations/`: D1 SQL migrations (`0001_initial.sql`, `0002_mcp_oauth.sql`), applied
  automatically during Cloudflare Pages `master` builds before app compilation (and locally via
  `npm run db:local`), never edited once applied remotely.
- `scripts/`: `pages-build.mjs` (migration-first Cloudflare Pages / local build wrapper) and
  `mint-token.mjs` (clipboard-delivered bearer token minter).
- `src/model/`: pure TypeScript domain types, Zod schemas (`schemas.ts`), and official maintenance
  schedule + status calculation engine (`schedule.ts`), with no React or DOM dependencies.
- `src/App.tsx`, `src/main.tsx`, `src/index.css`: React frontend shell (Phase 0 health + build
  footer; dashboard and tabs in Phases 1–2).
- `server/`: server helpers shared by Pages Functions (`access.ts` for Cloudflare Access JWT
  verification, `http.ts` for JSON responses and CSRF header checks).
- `functions/api/`: Cloudflare Pages Functions (`_middleware.ts`, `health.ts`, `[[path]].ts`).
- `public/_headers`: Cloudflare Pages cache headers (`no-cache` for HTML, immutable for `/assets/`).
- `tests/`: Vitest unit tests (generic/invented test data only).
- `data/` (git-ignored): local personal import bundles (never committed).

## Rules (do not regress)

- Public repo safety: never commit VINs, personal names, personal repair comments, emails, Access
  team names, secrets, or the custom domain. All tests and fixtures use generic/invented data.
- Default git branch is `master` (never `main`). Line endings are LF (`.gitattributes`).
- Every `/api/*` route sits behind `functions/api/_middleware.ts`. Missing Access config fails
  closed (`503` / `401`). `ACCESS_DEV_BYPASS` is honored only on `localhost` / `127.0.0.1` and must
  never be set in Cloudflare production.
- State-changing API requests (`POST`, `PUT`, `PATCH`, `DELETE`) require
  `X-Requested-With: XMLHttpRequest`.
- Deployed app always renders a non-printing footer `Build <7-char sha>` from
  `CF_PAGES_COMMIT_SHA` (fallback `git rev-parse --short HEAD`).
- `wrangler.jsonc` is for D1 migration commands and local `pages dev` only — omit
  `pages_build_output_dir` so Cloudflare Pages dashboard bindings remain authoritative.
- `npm run build` (`scripts/pages-build.mjs`) must apply pending remote D1 migrations before
  typecheck/build when `CF_PAGES=1` and `CF_PAGES_BRANCH=master`, and fail closed on missing
  credentials or migration failure so code never deploys ahead of schema.

## Working rules

- Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run format:check` before reporting
  work done, and update `AGENTS.md` in the same commit.
- Never push half-finished work to `master` once Cloudflare Pages auto-deploy is connected.
- Report the 7-character commit sha after every push to `master`.

## Environment

- Windows 11, PowerShell 5.1 (no `&&`; use `;` or check `$LASTEXITCODE`).
- Node.js v26 at `C:\Program Files\nodejs`. GitHub CLI via GitHub plugin launcher (`gh.cmd`).
- Local D1 migrations: `npm run db:local` (writes to git-ignored `.wrangler/state`).
- Local Cloudflare Pages preview: `npm run build` then `npm run dev:cf` (`http://localhost:8788`).
- Vite dev server for UI work: `npm run dev` (`http://localhost:5173`).

## Decided: do not raise again

- Spreadsheet as the primary runtime store — declined 2026-12-27 — use Cloudflare D1 database
  instead, with one-time JSON import from the original spreadsheet.

## History

- `2026-12-27`: Initialized repository and started Phase 0.
- `2026-12-30`: Wired automatic migration-first remote D1 migrations into the Cloudflare Pages
  `master` build (`scripts/pages-build.mjs`) and removed manual remote migration workflow.
