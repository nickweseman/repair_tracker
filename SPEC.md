# SPEC.md — Vehicle Maintenance & Repair Tracker

## Overview

A private, database-backed web application for tracking vehicle maintenance, repair history, active
watch items, and fuel economy (MPG) for a 2001 Chevrolet Cavalier (2.2L OHV LN2 engine), hosted on
Cloudflare Pages with Cloudflare Pages Functions, Cloudflare D1 (SQLite), and Cloudflare Access.

The application compares recorded service history and current odometer readings against official
2001 Chevrolet Cavalier 2.2L OHV manufacturer maintenance intervals (supporting both **Short Trip /
City** and **Long Trip / Highway** schedules, evaluating both mileage and elapsed time — whichever
comes first) and highlights what is **Overdue**, **Due Soon**, **Up to Date**, or **Needs Inspection**.

## Goals

- **Fast, frictionless entry:** Adding a new repair/service entry, updating the odometer, logging a
  fuel fill-up, or adding a watch item must take minimal taps from desktop (Edge) or tablet (iPad
  Safari), including one-tap "Log Service" directly from any due maintenance item with the task,
  current odometer, and today's date pre-filled.
- **Official interval tracking:** Built-in official GM 2001 Chevrolet Cavalier 2.2L OHV maintenance
  intervals with clear mileage and time thresholds, plus per-item customization if needed.
- **Database persistence:** All vehicle data lives in Cloudflare D1 (no spreadsheet dependency, synced
  across devices).
- **Public-repo safety:** The repository is public and contains zero personal data (no VINs, names,
  personal notes, or the custom domain). Personal history is loaded via JSON import from a
  git-ignored file.
- **Honest status & offline clarity:** Show clear connection/error states; never display confident
  wrong data when data cannot be loaded.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4.
- **Backend:** Cloudflare Pages Functions (`functions/api/*`) + shared server modules (`server/*`).
- **Database:** Cloudflare D1 (SQLite) with SQL migrations (`migrations/`) applied automatically
  before the app build on `master` Cloudflare Pages builds (and locally via `npm run db:local`).
- **Auth:** Cloudflare Access (One-Time PIN, owner-only policy) verified server-side via JWKS JWT
  validation in `functions/api/_middleware.ts`. Local development uses `ACCESS_DEV_BYPASS` on
  `localhost`/`127.0.0.1` only (never enabled in production).
- **Testing & Formatting:** Vitest, TypeScript (`tsc --noEmit`), Prettier.

## Official 2001 Chevrolet Cavalier 2.2L OHV (LN2) Maintenance Intervals

Intervals track **both mileage and time** (whichever comes first). "Due Soon" triggers within 15%
of the interval (or 500 miles / 30 days, whichever is larger).

| Key              | Task                                          | Short Trip / City                               | Long Trip / Highway | Source / Notes                                        |
| ---------------- | --------------------------------------------- | ----------------------------------------------- | ------------------- | ----------------------------------------------------- |
| `oil_change`     | Engine Oil & Filter Change                    | 3,000 mi / 3 mo (or 5,000 mi / 12 mo synthetic) | 7,500 mi / 12 mo    | GM Owner's Manual (5W-30, ~4.0–4.5 qt)                |
| `tire_rotation`  | Tire Rotation                                 | 3,000 mi / 6 mo                                 | 7,500 mi / 12 mo    | GM Owner's Manual                                     |
| `chassis_lube`   | Chassis & Suspension Lubrication / Inspection | 6,000 mi / 6 mo                                 | 7,500 mi / 12 mo    | GM Owner's Manual                                     |
| `wiper_blades`   | Windshield Wiper Blades                       | 12 mo                                           | 12 mo               | Standard wear item (17" / 22")                        |
| `air_filter`     | Engine Air Filter                             | 15,000 mi / 36 mo                               | 30,000 mi / 36 mo   | GM Owner's Manual (15k dusty/severe, 30k normal)      |
| `fuel_filter`    | Inline Fuel Filter                            | 30,000 mi / 48 mo                               | 45,000 mi / 60 mo   | Recommended GM inline filter interval                 |
| `brake_fluid`    | Brake Fluid Flush & Brake Inspection          | 30,000 mi / 36 mo                               | 45,000 mi / 36 mo   | DOT 3 hydraulic brake fluid (moisture absorption)     |
| `brake_pads`     | Front Brake Pads & Rotors Inspection          | 30,000 mi / 48 mo                               | 45,000 mi / 60 mo   | Wear item; inspect every oil change                   |
| `trans_fluid`    | Automatic Transaxle Fluid & Filter            | 50,000 mi / 60 mo                               | 60,000 mi / 72 mo   | GM Severe: 50,000 mi; Dexron III / VI                 |
| `drive_belt`     | Serpentine / Accessory Drive Belt             | 60,000 mi / 60 mo                               | 60,000 mi / 72 mo   | GM Owner's Manual inspection at 60k                   |
| `power_steering` | Power Steering Fluid Service                  | 50,000 mi / 60 mo                               | 60,000 mi / 72 mo   | Recommended hydraulic fluid service                   |
| `spark_plugs`    | Spark Plugs & Ignition Wires                  | 100,000 mi / 96 mo                              | 100,000 mi / 120 mo | GM Owner's Manual 100k; inspect plugs/wires earlier   |
| `coolant`        | Cooling System Service (DEX-COOL)             | 150,000 mi / 60 mo                              | 150,000 mi / 60 mo  | GM Owner's Manual (150k mi or 5 yrs, orange DEX-COOL) |
| `battery`        | 12V Battery Test / Replacement                | 48 mo                                           | 48 mo               | Typical 3–5 yr lifespan                               |

## Data Model (Cloudflare D1)

1. `vehicles`: `id`, `name`, `year`, `make`, `model`, `engine`, `vin`, `purchase_info`,
   `current_odometer`, `odometer_updated_at`, `driving_schedule` (`city` | `highway`), `epa_city`,
   `epa_highway`, `epa_combined`, `created_at`, `updated_at`.
2. `maintenance_rules`: `id`, `vehicle_id`, `category_key`, `label`, `description`,
   `city_interval_miles`, `city_interval_months`, `highway_interval_miles`,
   `highway_interval_months`, `official_source`, `enabled`, `sort_order`.
3. `service_entries`: `id`, `vehicle_id`, `category_key` (nullable for ad-hoc repairs/notes),
   `task`, `service_date` (`YYYY-MM-DD`), `date_estimated` (boolean), `mileage` (nullable int),
   `mileage_estimated` (boolean), `cost_cents` (nullable int), `shop` (nullable text), `comments`,
   `created_at`, `updated_at`.
4. `watch_items`: `id`, `vehicle_id`, `title`, `severity` (`high` | `medium` | `low`), `status`
   (`open` | `monitoring` | `resolved`), `notes`, `first_noted_date`, `resolved_date`,
   `created_at`, `updated_at`.
5. `fuel_entries`: `id`, `vehicle_id`, `fill_date`, `gallons`, `prev_odometer`, `odometer`,
   `partial_fill` (boolean), `notes`, `created_at`.

## Phases

### Phase 0 — Project Scaffold, Data Model, Auth & Local D1

- Git repo initialized on `master` with day-one files (`.gitattributes`, `.gitignore`, `SPEC.md`,
  `AGENTS.md`, `CLAUDE.md`, `.prettierrc.json`, `public/_headers`).
- React + Vite + TypeScript + Tailwind v4 + Vitest setup with `Build <7-char sha>` non-printing
  footer (`CF_PAGES_COMMIT_SHA` fallback `git rev-parse --short HEAD`).
- D1 migration `migrations/0001_initial.sql` applied locally.
- Pure TypeScript data model (`src/model/schemas.ts`, `src/model/schedule.ts`) with official 2001
  Cavalier 2.2L OHV intervals and unit tests.
- Pages Functions middleware (`functions/api/_middleware.ts`), Cloudflare Access JWT verification
  (`server/access.ts`), CSRF header check (`X-Requested-With: XMLHttpRequest`), and `/api/health`.
- Git-ignored import bundle (`data/cavalier-import.json`) generated from the owner's spreadsheet and
  validated against the import schema.
- **Done when:** `npm run typecheck`, `npm test`, `npm run build`, `npm run format:check`, and
  `npm run db:local` all pass, and the owner signs off on Phase 0.

### Phase 1 — Maintenance Dashboard, Interval Engine & Quick Entry API

- Full CRUD API routes in `functions/api/` for vehicle, maintenance rules, service entries, watch
  items, and fuel entries, plus JSON import/export endpoints.
- Dashboard UI showing:
  - Vehicle summary bar with inline odometer quick-update and City/Highway schedule toggle.
  - Highlighted **Needs Attention** section (Overdue & Due Soon items sorted by urgency, with both
    miles and months remaining/overdue).
  - Full maintenance schedule table/cards with last performed date/mileage, official interval, and
    one-tap **"Log Service"** modal pre-filled with task, today's date, and current odometer.
  - Persistent **"+ Log Repair"** primary button accessible from every view.
- **Done when:** Adding, editing, and deleting service entries updates D1 and immediately
  recalculates maintenance status; all unit/API tests pass; verified in browser.

### Phase 2 — Service History, Watch Items, Fuel/MPG & Import/Export

- **Service Log tab:** Full searchable, filterable history (by category, year, or keyword), cost
  summary, estimated date/mileage badges, edit/delete, and quick-add.
- **Watch Items tab:** Track ongoing/intermittent issues (e.g. slow leaks, recurring lights,
  mechanic recommendations) with severity and open/monitoring/resolved status.
- **Fuel / MPG tab:** Fill-up log, quick-add fill-up, average MPG vs. EPA city/highway/combined
  ratings, and trend chart.
- **Import / Export modal:** One-click JSON import (loads `data/cavalier-import.json` cleanly into
  D1) and full JSON backup export.
- **Done when:** Owner's git-ignored import file loads cleanly into local D1 with all entries
  verified, all tests pass, and owner signs off.

### Phase 3 — GitHub Push & Cloudflare Production Deployment

- Push to GitHub (`master`), create Cloudflare D1 database, apply remote migrations, configure
  Cloudflare Pages project + custom domain + Cloudflare Access (One-Time PIN, owner-only).
- Verify unauthenticated requests return `302` to Access on `/` and `/api/*`.
- Import owner's data into production D1 and verify live build footer.
- **Done when:** Live site works on desktop Edge and iPad Safari behind Access, and build sha is
  verified.

## Approved Decisions

- `2026-12-27`: Use Cloudflare D1 database (with Cloudflare Pages + Access) rather than a
  spreadsheet-backed static app, with fast/easy entry for new repairs and a git-ignored JSON import
  for existing history.
- `2026-12-27`: Expand to multi-vehicle support (2001 Chevrolet Cavalier 2.2L OHV and 2016
  Chevrolet Equinox 2.4L DOHC) with a header vehicle selector dropdown and v2 multi-vehicle JSON
  import/export.
- `2026-12-27`: Add a dual-auth (static bearer token + OAuth 2.1) Streamable HTTP MCP endpoint at
  `/mcp` following global project conventions (`cars:read` and `cars:write` scopes, D1-backed OAuth
  state, and 3-app Cloudflare Access layout).
- `2026-12-30`: Run remote D1 migrations automatically inside the Cloudflare Pages `master` build
  (`scripts/pages-build.mjs`) strictly before typecheck/Vite build, failing the deploy on missing
  credentials or migration failure so code never deploys ahead of schema (no manual remote
  migration step; native Pages deploy on push stays).
