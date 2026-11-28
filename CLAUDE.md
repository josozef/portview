# CLAUDE.md

Guidance for Claude Code when working in this repository.

@AGENTS.md

## Project

PortView is a personal investment portfolio tracker. Users own portfolios; each
portfolio has a ledger of transactions (buys, sells, dividends, cash moves), and
current holdings are **derived** from that ledger rather than stored.

## Stack

- **Next.js 16** (App Router, `src/` dir, Turbopack, Cache Components on by default). APIs differ from older Next.js; read `node_modules/next/dist/docs/` before using an unfamiliar API. Notably, `middleware.ts` is now `src/proxy.ts`, and `cookies()`/`headers()`/`params` are async.
- **TypeScript** (strict), path alias `@/*` → `src/*`.
- **Tailwind CSS v4** (CSS-first config in `src/app/globals.css`; there is no `tailwind.config`).
- **shadcn/ui** (new-york style, neutral, lucide icons). Components live in `src/components/ui/` and are owned source; edit them freely. Add more with `npx shadcn@latest add <name>`.
- **Supabase** (Postgres + Auth) via `@supabase/ssr`.
- Deployed on **Vercel** from GitHub `josozef/portview`.

## Commands

```bash
npm run dev     # dev server at http://localhost:3000
npm run build   # production build (also type-checks)
npm run lint    # ESLint
npx tsc --noEmit
```

There is no test runner yet.

## Layout

- `src/app/(app)/` — signed-in app pages sharing the sidebar shell (`dashboard`, `holdings`, `transactions`). `/` redirects to `/dashboard`.
- `src/components/layout/` — app shell and nav (`nav-items.ts` is the single list of nav links).
- `src/lib/supabase/` — `client.ts` (Client Components), `server.ts` (Server Components / Server Functions / Route Handlers), `proxy.ts` (session refresh used by `src/proxy.ts`), `env.ts` (env vars + `isSupabaseConfigured`).
- `src/lib/data/sample.ts` — placeholder data used until pages query Supabase.
- `src/types/database.ts` — DB types; hand-written now, regenerate with `supabase gen types` once the project exists.
- `supabase/migrations/` — SQL schema (source of truth). `supabase/seed.sql` — local sample prices.

## Conventions

- Money/quantities are Postgres `numeric`; never store derived totals. Add new derived figures to the `holdings` view or compute them in TS.
- Every new table gets RLS enabled plus policies scoped to `auth.uid()` (through `portfolios.user_id`). Views use `security_invoker = true`.
- Schema changes go in a new timestamped file in `supabase/migrations/`; update `src/types/database.ts` to match.
- Create a Supabase client per request on the server; never in module scope.
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may be exposed to the browser. A secret key, if added, stays server-only.
- The app must build and render without Supabase env vars (the proxy and `SetupNotice` check `isSupabaseConfigured`).
- Use `text-gain` / `text-loss` for positive/negative values and `tabular-nums` for numeric columns.
