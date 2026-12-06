# CLAUDE.md

Guidance for Claude Code when working in this repository.

@AGENTS.md

## Project

PortSniper (https://portsniper.com; repo still named `portview`) is a personal
investment portfolio tracker. It keeps **current positions only**, daily account
value snapshots, and cash flows (deposits, withdrawals, transfers). No trade
history, except a rolling 30-day window of buys and sells (`trades`) that the AI
portfolio read uses to spot recent tactical tilts. Returns are time-weighted from snapshots net of flows. Data comes from
SnapTrade (each user brings an encrypted personal key) plus manual accounts.
Design: `docs/superpowers/specs/2026-11-29-portfolio-import-design.md`.

## Stack

- **Next.js 16** (App Router, `src/` dir, Turbopack, Cache Components on by default). APIs differ from older Next.js; read `node_modules/next/dist/docs/` before using an unfamiliar API. Notably, `middleware.ts` is now `src/proxy.ts`, and `cookies()`/`headers()`/`params` are async.
- **TypeScript** (strict), path alias `@/*` → `src/*`.
- **Tailwind CSS v4** (CSS-first config in `src/app/globals.css`; there is no `tailwind.config`).
- **shadcn/ui** (new-york style, neutral, lucide icons). Components live in `src/components/ui/` and are owned source; edit them freely. Add more with `npx shadcn@latest add <name>`.
- **Supabase** (Postgres + Auth) via `@supabase/ssr`.
- Deployed on **Vercel** from GitHub `josozef/portview`, at https://portsniper.com. One-time setup: `docs/setup.md`.
- **Vitest** for unit tests (`src/**/*.test.ts`; mock `server-only` with `vi.mock`).

## Commands

```bash
npm run dev     # dev server at http://localhost:3000
npm run build   # production build (also type-checks)
npm run lint    # ESLint
npm test        # Vitest
npx tsc --noEmit
```

## Layout

- `src/app/(app)/` — signed-in app pages sharing the top-nav shell (`dashboard`, `holdings`, `cash-flows`, `settings`). `src/app/api/cron/sync` is the nightly job.
- `src/app/(marketing)/` — public landing page (`/`) and `/features`, open without a session (`MARKETING_PATHS` in `src/lib/auth/paths.ts`); signed-in members visiting `/` go to `/dashboard`. Feature screenshots are real components with made-up data from `src/lib/demo/data.ts`, rendered at `/demo-screens` (dev only) and captured by `scripts/capture-screenshots.mjs` into `src/components/marketing/screenshots/`. Never use real account data there.
- `src/components/layout/` — app shell, top nav and avatar menu (`nav-items.ts` is the single list of nav links; Settings and Sign out live in `user-menu`). Full-width pages are listed in `src/lib/layout/wide-routes.ts`.
- `src/lib/supabase/` — `client.ts` (Client Components), `server.ts` (Server Components / Server Functions / Route Handlers), `admin.ts` (service role; only after an explicit ownership check), `proxy.ts` (session refresh + allowlist, used by `src/proxy.ts`), `env.ts` (env vars + `isSupabaseConfigured`).
- `src/lib/providers/` (SnapTrade), `src/lib/sync/` (sync engine), `src/lib/flows/` (flow classifier), `src/lib/performance/` (daily series + returns), `src/lib/market/` (benchmarks, risk-free), `src/lib/dashboard/`, `src/lib/allocation/`, `src/lib/holdings/` (rows, grouping by account/portfolio), `src/lib/dividends/` (yield, income, yearly totals), `src/lib/statements/` (month-end value from a statement PDF's text; PDFs are read in the browser with `unpdf`).
- Portfolios live in the `portfolios` table (name only); `accounts.portfolio_id` links an account to at most one (`src/lib/portfolios/`). `accounts.group_name` is the old free-text version: unused, to be dropped. Dividends: received ones come from SnapTrade `DIVIDEND` transactions (`dividends` table); per-share history comes from Tiingo nightly (`dividend_events`, max 40 symbols/run, weekly per symbol).
- Asset classes: `instrument_classes` (shared, seeded) + `user_instrument_classes` (overrides) drive `src/lib/allocation/classify.ts`; exposure is market value (`exposureOf`). Fund look-through comes from EODHD nightly (`fund_exposures`, `security_profiles`; `src/lib/market/eodhd.ts`, max 100 symbols/run, weekly per symbol) and is combined in `src/lib/lookthrough/`. Style box: per-stock valuation/growth in `security_profiles`, ranked against SPY's holdings (`src/lib/lookthrough/style.ts`); the nightly run also profiles SPY's and held funds' US holdings (max 300/run).
- `src/lib/data/` — shared Supabase queries.
- `src/types/database.ts` — DB types; hand-written now, regenerate with `supabase gen types` once the project exists.
- `supabase/migrations/` — SQL schema (source of truth). `supabase/seed.sql` — empty.

## Conventions

- Money/quantities are Postgres `numeric`; never store derived totals. Compute derived figures in TS.
- Every new table gets RLS enabled plus policies scoped to `auth.uid()` (through `accounts.user_id`). References between a user's rows use composite `(id, user_id)` foreign keys. Views use `security_invoker = true`.
- Schema changes go in a new timestamped file in `supabase/migrations/`; update `src/types/database.ts` to match.
- Create a Supabase client per request on the server; never in module scope.
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may be exposed to the browser. `SUPABASE_SECRET_KEY`, `PORTSNIPER_ENCRYPTION_KEY`, `CRON_SECRET`, `TIINGO_API_KEY`, `FRED_API_KEY`, `EODHD_API_KEY` and `ANTHROPIC_API_KEY` stay server-only.
- The app must build and render without Supabase env vars (the proxy and `SetupNotice` check `isSupabaseConfigured`).
- Use `text-gain` / `text-loss` for positive/negative values and `tabular-nums` for numeric columns.
