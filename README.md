# Repair Tracker

A private multi-vehicle maintenance and repair tracker built for a 2001 Chevrolet Cavalier (2.2L
OHV) and 2016 Chevrolet Equinox (2.4L DOHC), comparing service history against official manufacturer
maintenance intervals (mileage and elapsed time) to highlight overdue and upcoming repairs.

## Stack

- React 19 + TypeScript + Vite + Tailwind CSS v4
- Cloudflare Pages + Pages Functions + Cloudflare D1 (SQLite)
- Cloudflare Access (One-Time PIN)
- Vitest + Prettier

## Deployment & Rollback

- **Deploy path:** Push to `master` = full production deploy (including remote D1 migrations — no
  manual migration step).
- **Migration-first ordering:** Cloudflare Pages runs `npm run build` (`scripts/pages-build.mjs`).
  When `CF_PAGES=1` and `CF_PAGES_BRANCH=master`, the wrapper applies pending remote D1 migrations
  (`npx --yes wrangler@4 d1 migrations apply DB --remote --force`) **before** running typecheck and
  `vite build`. If credentials are missing or a migration fails, the build exits non-zero
  immediately so new code never deploys ahead of schema. Local builds and non-`master` branches skip
  remote migrations.
- **Rollback:** Revert the commit on `master` and push (triggers a fresh automated Pages deploy), or
  roll back to a prior deployment in Cloudflare Pages (**Deployments → Rollback**). Applied D1
  migrations are forward-only (Wrangler rolls back a migration only if it fails mid-apply); keep new
  migrations additive/backward-compatible and use Cloudflare D1 Time Travel for emergency data
  recovery.

### Required Cloudflare Pages Production Variables & Secrets

Configured in Cloudflare Pages Production settings (never committed):

- `ACCESS_TEAM_DOMAIN` — Cloudflare Access team domain for JWT verification
- `ACCESS_AUD` — Cloudflare Access application audience tag
- `PUBLIC_URL` — Public origin used for OAuth 2.1 metadata and audience validation
- `MCP_TOKEN_HASH` — Salted PBKDF2-SHA256 hash of the static `/mcp` bearer token (minted via
  `npm run mint-token`)
- `OAUTH_SIGNING_KEY` — Signing secret for `/mcp` OAuth 2.1 tokens
- `CLOUDFLARE_API_TOKEN` — Scoped Cloudflare API token (D1 Edit) used during `master` Pages builds
  to apply remote D1 migrations
- `CLOUDFLARE_ACCOUNT_ID` — Cloudflare account ID paired with `CLOUDFLARE_API_TOKEN` during `master`
  Pages builds

## Development

```bash
npm install
npm run db:local
npm run dev
```

To run with local Cloudflare Pages Functions and local D1:

```bash
npm run build
npm run dev:cf
```

## Verification

```bash
npm run typecheck
npm test
npm run build
npm run format:check
```
