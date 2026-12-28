# AGENTS.md

Vehicle Maintenance & Repair Tracker: a private multi-vehicle web application for tracking car
repairs, official manufacturer maintenance intervals, ongoing watch items, and fuel economy (2001
Chevrolet Cavalier 2.2L OHV and 2016 Chevrolet Equinox 2.4L DOHC). React + Vite + TypeScript
frontend on Cloudflare Pages, backed by Pages Functions and Cloudflare D1 (SQLite), protected by
Cloudflare Access.

Read `SPEC.md` before starting work. Follow `AGENTS-global.md` (located in `dev-backup-scripts`
outside this repo). One phase at a time; stop at each phase's "Done when" for owner sign-off.
`CLAUDE.md` is always the single line `@AGENTS.md`.

## Status (as of 2026-12-27)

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
- **Phase 3 + Multi-Vehicle Update (deployed, awaiting owner real-device verification):**
  Cloudflare D1 (`repair-tracker`), remote migration `0001_initial.sql`, Cloudflare Pages project
  (`repair-tracker`) auto-deploying from `master`, custom domain + DNS CNAME, Cloudflare Access
  (One-Time PIN, owner-only policy, 1-month session), multi-vehicle header dropdown switcher,
  2016 Chevrolet Equinox 2.4L official maintenance presets, v2 multi-vehicle JSON import/export,
  and git-ignored `data/cars-import.json` (both vehicles) + `data/equinox-import.json`.
- Tests: `npm test` 21/21 passing (`schedule.test.ts`, `access.test.ts`, `format.test.ts`,
  `db.test.ts`, `fuel.test.ts`).

## Where work picks up next

Owner verifies the live site on desktop Edge and iPad Safari behind Cloudflare Access, clicks
**Import JSON** to load git-ignored `data/cars-import.json` (both vehicles at once) into production
D1, tests switching between the two cars in the header dropdown, and confirms the
`Build <7-char sha>` footer.

## Cloudflare setup

Created 2026-12-27 via Cloudflare MCP (free plan):

- D1 database `repair-tracker`; its UUID is in `wrangler.jsonc`. `0001_initial.sql` is applied
  remotely and recorded in `d1_migrations`, so `npm run db:remote` continues cleanly from there.
- Pages project `repair-tracker`, Git integration: production branch `master`, build command
  `npm run build`, output `dist`, preview deployments off, fail closed (`fail_open: false`).
  Production binding: `DB`. Production variables: `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`. Preview
  has no bindings or variables.
- Access app `"Repair Tracker"`: self-hosted, path blank, owner-only policy, One-Time PIN only,
  1-month session (`730h`), no bypasses, covering the custom domain, `pages.dev` address, and
  `*.` that address.

## Layout

- `SPEC.md`: product spec, official 2001 Cavalier 2.2L OHV intervals, schema, and phased exit
  criteria.
- `migrations/`: D1 SQL migrations (`0001_initial.sql`), applied by hand (`npm run db:local` /
  `npm run db:remote`), never edited once applied remotely.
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
- `wrangler.jsonc` is for D1 commands and local `pages dev` only — omit `pages_build_output_dir` so
  Cloudflare Pages dashboard bindings remain authoritative.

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
