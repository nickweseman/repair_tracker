# Repair Tracker

A private vehicle maintenance and repair tracker built for a 2001 Chevrolet Cavalier (2.2L OHV),
comparing service history against official GM maintenance intervals (mileage and elapsed time) to
highlight overdue and upcoming repairs.

## Stack

- React 19 + TypeScript + Vite + Tailwind CSS v4
- Cloudflare Pages + Pages Functions + Cloudflare D1 (SQLite)
- Cloudflare Access (One-Time PIN)
- Vitest + Prettier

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
