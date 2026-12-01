# Top nav, unified holdings table, dividend view — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Horizontal top nav with an avatar menu, a full-width single holdings table with Group by (None/Account/Portfolio), and a Dividends view backed by SnapTrade dividend transactions and Tiingo per-share history.

**Architecture:** Layout changes live in `src/components/layout/`. Holdings grouping and dividend math are pure functions in `src/lib/holdings/` and `src/lib/dividends/`, unit tested with Vitest. The sync engine gains a dividend write path through `SyncStore`; a nightly Tiingo job fills shared `dividend_events`. Pages are Server Components reading URL search params.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, shadcn/ui (radix-ui), Supabase, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-top-nav-holdings-views-design.md`

## Global Constraints

- Read `node_modules/next/dist/docs/` before using an unfamiliar Next API; `searchParams` and `cookies()` are async.
- App must build and render without Supabase env vars (`isSupabaseConfigured`).
- New tables: RLS on; user tables scoped through `accounts.user_id` with composite `(account_id, user_id)` FK; shared market tables service-role write, `authenticated` select `using (true)`.
- Schema changes in a new file `supabase/migrations/20261201000000_dividends.sql`; mirror in `src/types/database.ts`.
- `text-gain`/`text-loss` for signed values; `tabular-nums` on numeric columns.
- Estimated figures are labeled "est." and rendered muted (`text-muted-foreground`).
- Tiingo: at most **40** dividend-symbol refreshes per nightly run; refresh age **7 days**; history window **2 years**.
- Dividend history reload lookback: **730 days** (reuse `DEFAULT_LOOKBACK_DAYS`).
- Commit after each task with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A symbol with dots (`BRK.B`) must query Tiingo as `BRK-B`, not 404 forever → test in Task 6.
2. A stock split inside the 2-year window must not double/halve annual dividend per share → test in Task 6.
3. A position held in two accounts gets "Received (12 mo)" per account, not summed across both → test in Task 7.
4. An account with no portfolio name appears as "Unassigned" and sorts after named portfolios → test in Task 2.
5. A failed dividend-history reload must not mark `dividends_loaded_at`, so the next sync retries → test in Task 5.

---

### Task 1: Top nav with avatar menu, full-width opt-in

**Files:**
- Modify: `src/components/layout/app-shell.tsx`, `src/components/layout/nav-items.ts`
- Rename: `src/components/layout/sidebar-nav.tsx` → `src/components/layout/top-nav.tsx` (export `TopNav`)
- Create: `src/components/layout/user-menu.tsx`
- Add via CLI: `src/components/ui/dropdown-menu.tsx`, `src/components/ui/avatar.tsx`

**Interfaces:**
- Produces: pages opt into full width by rendering a root element with `data-wide` (Task 3 uses it).

- [ ] **Step 1:** `npx shadcn@latest add dropdown-menu avatar` and confirm both files appear in `src/components/ui/`.
- [ ] **Step 2:** Remove Settings from `navItems`. Rename `SidebarNav` → `TopNav` (horizontal, `overflow-x-auto` on small screens, same active styles using `bg-accent`/`text-accent-foreground` instead of sidebar tokens).
- [ ] **Step 3:** `UserMenu` (Server Component, async): when `!isSupabaseConfigured` return `null`; otherwise `createClient()` → `supabase.auth.getClaims()` → `email = data?.claims?.email`. Render a client `DropdownMenu` whose trigger is an `Avatar` with `AvatarFallback` = first letter of email uppercased (`?` when absent), `aria-label="Account menu"`. Items: label with the email, separator, `Settings` (Link `/settings`, `Settings` icon), `Sign out` (a `<form action={signOut}>` with a full-width button, `LogOut` icon). Split into `user-menu.tsx` (server, fetch) and an inner client component in the same folder (`user-menu-client.tsx`) for the dropdown.
- [ ] **Step 4:** `AppShell`: `flex min-h-screen flex-col`; sticky `header` (`sticky top-0 z-40 border-b bg-background/95 backdrop-blur`) with an inner row `flex h-14 items-center gap-6 px-4 md:px-6`: `Logo`, `TopNav` (`flex-1`, hidden below `md`), `<Suspense fallback={<div className="size-8 rounded-full bg-muted" />}><UserMenu /></Suspense>`. Below `md`, a second row renders `TopNav`. `main` keeps the container as `mx-auto w-full max-w-6xl p-4 md:p-8 has-[[data-wide]]:max-w-none md:has-[[data-wide]]:px-6`. Delete the old sidebar and `SignOutButton`.
- [ ] **Step 5:** Verify: `npx tsc --noEmit && npm run lint && npm run build` all succeed. Start `npm run dev`, open `/dashboard` in the browser pane: nav is horizontal, avatar opens a menu with Settings and Sign out, Settings navigates. Check at 375px width that links scroll horizontally and nothing overflows the page.
- [ ] **Step 6:** Commit `feat: horizontal top nav with avatar menu`.

### Task 2: Holdings grouping (pure)

**Files:**
- Create: `src/lib/holdings/groups.ts`
- Test: `src/lib/holdings/groups.test.ts`

**Interfaces:**
- Consumes: `HoldingRow` from `src/lib/holdings/rows.ts`.
- Produces:
  ```ts
  export type GroupBy = "none" | "account" | "portfolio";
  export const UNASSIGNED = "Unassigned";
  export function parseGroupBy(v: string | undefined): GroupBy; // default "account"; "flat" legacy → "none"
  export type GroupAccount = { id: string; display_name: string; group_name: string | null };
  export type RowGroup<R> = { key: string; label: string; accountIds: string[]; rows: R[] };
  export function groupRows<R extends { accountId: string; marketValue: number | null }>(
    rows: R[], accounts: GroupAccount[], by: GroupBy,
  ): RowGroup<R>[];
  ```
  `HoldingRow` gains `portfolio: string | null` (set in `buildHoldingRows` from `group_name`; add `group_name` to `AccountLite`).

- [ ] **Step 1: Write failing tests** in `groups.test.ts`:
  - `parseGroupBy(undefined) === "account"`, `parseGroupBy("flat") === "none"`, `parseGroupBy("portfolio") === "portfolio"`, `parseGroupBy("junk") === "account"`.
  - `none` → exactly one group, `key: "all"`, `label: "All holdings"`, all rows, row order preserved.
  - `account` → one group per account that has rows, `label` = display_name, `accountIds: [id]`; groups ordered by summed |marketValue| descending.
  - `portfolio` with accounts `{a1,"Fid 1","Safe"}, {a2,"Fid 2","Safe"}, {a3,"Schwab","Risky"}, {a4,"Manual",null}` → groups `Safe` (accountIds `[a1,a2]`), `Risky`, `Unassigned` (`[a4]`), where `Unassigned` is last regardless of value.
  - An account with zero rows still appears as an `account` group when it is in `accounts` (so its cash header shows) — rows `[]`.
- [ ] **Step 2:** `npx vitest run src/lib/holdings/groups.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement `groups.ts`; update `rows.ts` (`portfolio` field) and its test fixture expectations in `rows.test.ts`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: group holdings by account or portfolio`.

### Task 3: Single holdings table, Group by + View controls, "Portfolio" copy

**Files:**
- Create: `src/components/segmented-links.tsx`
- Modify: `src/app/(app)/holdings/page.tsx`, `src/components/holdings/holdings-table.tsx`, `src/app/(app)/dashboard/page.tsx`, `src/components/settings/accounts-list.tsx`, `src/components/settings/manual-account-form.tsx`

**Interfaces:**
- Consumes: `groupRows`, `parseGroupBy`, `GroupBy` (Task 2); `data-wide` (Task 1).
- Produces:
  ```ts
  // segmented-links.tsx
  export function SegmentedLinks(props: { label: string; options: { href: string; label: string; active: boolean }[] }): JSX.Element;
  // holdings page
  export type HoldingsView = "detailed" | "dividends";
  export function parseView(v: string | undefined): HoldingsView; // "flat" or unknown → "detailed"
  export type GroupHeader = { key: string; label: string; detail: string | null; rows: HoldingRow[] };
  // holdings-table.tsx
  export function HoldingsTable(props: { groups: GroupHeader[]; showAccount: boolean; showGroupHeaders: boolean }): JSX.Element;
  ```
  Put `parseView` in `src/lib/holdings/groups.ts` next to `parseGroupBy` with a test (`undefined`/`"flat"`/`"x"` → `"detailed"`, `"dividends"` → `"dividends"`).

- [ ] **Step 1:** Add the `parseView` tests and implementation; `npm test` → PASS.
- [ ] **Step 2:** `SegmentedLinks`: a `role="group"` `aria-label={label}` inline-flex with rounded border; each option a `Link` with `aria-current` when active (styling matches the dashboard's `Pill`). Replace the dashboard's local `Pill` group usage with it and set its label to "Portfolio".
- [ ] **Step 3:** Holdings page: read `view`, `group`, `sort` from `searchParams`; build an `hrefWith(search, patch)` helper preserving the other params. Root `<div data-wide className="flex flex-col gap-4">`. Toolbar row: left "Total {formatCurrency(total)} · as of {latest date}", right `SegmentedLinks` "View" (Detailed / Dividends) and "Group by" (None / Account / Portfolio). One `Card` > `CardContent` with the table. Group header `detail`: account → `"{value} · cash {cash}"` from its snapshot; portfolio → summed snapshot value of its `accountIds`; none → null. When `view === "dividends"`, render the placeholder `<p>` "Dividends view coming soon" (replaced in Task 8).
- [ ] **Step 4:** `HoldingsTable`: for each group, when `showGroupHeaders`, a `TableRow` with `bg-muted/50 font-medium` containing the label (+ `detail` in muted text) in the first cell, empty Account cell when shown, and subtotal cells for Market value, Cost basis, Unrealized (with tone), Weight (sums of non-null row values; `—` when all null). Empty group → one muted row "No positions." `showAccount` = `group !== "account"`; `showGroupHeaders` = `group !== "none"`.
- [ ] **Step 5:** Copy: settings input placeholder "Portfolio (e.g. Safe, Risky)", `aria-label="Portfolio"`; manual form label "Portfolio". Dashboard nav `aria-label="Portfolio"`.
- [ ] **Step 6:** Verify: `npx tsc --noEmit && npm run lint && npm test && npm run build`. In the browser pane, `/holdings` fills the window width; each Group by option renders one table with the right headers; `/holdings?view=flat` shows the ungrouped table; the dashboard filter still works.
- [ ] **Step 7:** Commit `feat: single holdings table with group by and view switcher`.

### Task 4: Dividend schema

**Files:**
- Create: `supabase/migrations/20261201000000_dividends.sql`
- Modify: `src/types/database.ts`

**Interfaces:**
- Produces tables (DB names used by Tasks 5–8):
  - `dividends(id uuid pk default gen_random_uuid(), account_id uuid not null, user_id uuid not null default auth.uid(), pay_date date not null, symbol text not null, amount numeric(20,6) not null, external_txn_id text not null, description text, raw jsonb, created_at timestamptz not null default now(), unique (account_id, external_txn_id), foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade)`; index `(user_id, pay_date)`; RLS policy "Users read their dividends" `for select to authenticated using ((select auth.uid()) = user_id)` (writes are service role only).
  - `dividend_events(symbol text, ex_date date, amount_per_share numeric(20,8) not null, primary key (symbol, ex_date))`; RLS, select for authenticated.
  - `dividend_symbols(symbol text primary key, refreshed_at timestamptz, last_error text)`; RLS, select for authenticated.
  - `alter table public.accounts add column dividends_loaded_at timestamptz;`

- [ ] **Step 1:** Write the migration. Confirm `accounts` has a `unique (id, user_id)` (from `20261130000000_account_links_same_owner.sql`); if not, add it in this migration.
- [ ] **Step 2:** Add the three tables and the new column to `src/types/database.ts` (Row/Insert/Update/Relationships, matching existing style).
- [ ] **Step 3:** `npx tsc --noEmit` → PASS. If the Supabase CLI is linked, `npx supabase db lint` or `npx supabase db reset` locally succeeds; otherwise note that it's unverified against a live DB.
- [ ] **Step 4:** Commit `feat: dividend tables`.

### Task 5: Sync stores dividend transactions, one-time history reload

**Files:**
- Modify: `src/lib/sync/types.ts`, `src/lib/sync/sync.ts`, `src/lib/sync/store.ts`, `src/lib/sync/fake-store.ts`
- Test: `src/lib/sync/sync.test.ts`

**Interfaces:**
- Consumes: tables from Task 4.
- Produces:
  ```ts
  export type DividendInput = { accountId: string; userId: string; payDate: string; symbol: string; amount: number; externalTxnId: string; description: string | null; raw: unknown };
  export function toDividendInput(t: ProviderTransaction, accountId: string, userId: string): DividendInput | null; // only type "DIVIDEND" with symbol and non-null amount
  // SyncStore additions
  insertDividendsIfAbsent(rows: DividendInput[]): Promise<void>;
  dividendsLoadedAt(accountId: string): Promise<string | null>;
  markDividendsLoaded(accountId: string, at: string): Promise<void>;
  ```

- [ ] **Step 1: Write failing tests** in `sync.test.ts` using `FakeStore` and the existing fake provider pattern:
  - `toDividendInput` returns null for `REI`, `BUY`, and for a `DIVIDEND` with `symbol: null`; maps a `DIVIDEND` of `amount: 184.72, symbol: "STOT", date: "2026-11-05"` to `{ payDate: "2026-11-05", amount: 184.72, symbol: "STOT" }`.
  - First sync of an account with `dividendsLoadedAt` null and a prior `lastSyncedAt`: provider `getTransactions` is called with `since = asOfDate − 730 days`; dividends are stored; `markDividendsLoaded` called with `startedAt`.
  - Second sync (loaded): `since` is the normal incremental window; re-reading the same dividend doesn't duplicate (FakeStore keyed by `(accountId, externalTxnId)`).
  - Provider throws on `getTransactions` → `dividendsLoadedAt` stays null (Review Focus 5).
- [ ] **Step 2:** `npx vitest run src/lib/sync/sync.test.ts` → FAIL.
- [ ] **Step 3:** Implement: in `syncConnection`, keep the existing `since` computation, then `if (!(await store.dividendsLoadedAt(accountId))) since = min(since, addDays(asOfDate, -DEFAULT_LOOKBACK_DAYS))`. After `insertFlowsIfAbsent`, `insertDividendsIfAbsent(transactions.map(toDividendInput).filter(Boolean))`, then `markDividendsLoaded` if it was unloaded. Flows from the wider window are fine to insert (insert-if-absent). Supabase store: `upsert(..., { onConflict: "account_id,external_txn_id", ignoreDuplicates: true })`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: store dividend transactions during sync`.

### Task 6: Tiingo dividend history refresh

**Files:**
- Create: `src/lib/market/dividends.ts`
- Modify: `src/lib/market/tiingo.ts`, `src/lib/market/fetch.ts`
- Test: `src/lib/market/dividends.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type TiingoDailyRow = { date: string; divCash: number; splitFactor: number };
  export type DividendEvent = { symbol: string; exDate: string; amountPerShare: number };
  export function tiingoSymbol(symbol: string): string; // "BRK.B" → "brk-b"
  export function fetchTiingoDaily(symbol: string, startDate: string, apiKey: string): Promise<TiingoDailyRow[]>; // in tiingo.ts
  export function toDividendEvents(symbol: string, rows: TiingoDailyRow[]): DividendEvent[]; // split-adjusted
  export const DIVIDEND_REFRESH_LIMIT = 40;
  export const DIVIDEND_REFRESH_DAYS = 7;
  export function refreshDividendHistory(db: Db, apiKey: string, now: Date, fetcher?: typeof fetchTiingoDaily): Promise<{ refreshed: number; failed: number }>;
  ```

- [ ] **Step 1: Write failing tests:**
  - `tiingoSymbol("BRK.B") === "brk-b"`, `tiingoSymbol("AAPL") === "aapl"`.
  - `toDividendEvents` keeps only `divCash > 0`; with rows `[{2025-03-01, div 1.0, split 1}, {2025-06-01, div 0, split 2}, {2025-09-01, div 0.5, split 1}]` returns `[{exDate: "2025-03-01", amountPerShare: 0.5}, {exDate: "2025-09-01", amountPerShare: 0.5}]` (Review Focus 2).
  - `refreshDividendHistory` with a fake db (in-memory object exposing the query builder methods used) and fake fetcher: picks symbols from `positions` with kind in `stock|etf|mutual_fund` (distinct), skips those refreshed < 7 days ago, refreshes oldest/null first, stops at 40; a fetcher throw records `last_error` and still sets `refreshed_at`, and counts as `failed`.
  If faking the Supabase builder is awkward, extract `selectStaleSymbols(held: string[], refreshed: Map<string, string | null>, now: Date, limit: number): string[]` as a pure function and test that instead, keeping `refreshDividendHistory` a thin I/O wrapper.
- [ ] **Step 2:** `npx vitest run src/lib/market/dividends.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Fetch `startDate = addDays(etToday(now), -730)`. Split adjustment: walk rows newest→oldest keeping a cumulative product of `splitFactor` from rows *after* each date; `amountPerShare = divCash / cumulative`. Replace a symbol's events in its window: delete `dividend_events` for the symbol with `ex_date >= startDate`, then insert. Upsert `dividend_symbols` with `refreshed_at = now`, `last_error`.
- [ ] **Step 4:** In `fetchMarketData`, after `syncMarketData`, call `refreshDividendHistory(db, tiingo, now)` (only needs the Tiingo key; run it even if FRED is missing — restructure the early return accordingly).
- [ ] **Step 5:** `npm test && npx tsc --noEmit` → PASS.
- [ ] **Step 6:** Commit `feat: nightly Tiingo dividend history`.

### Task 7: Dividend calculations (pure)

**Files:**
- Create: `src/lib/dividends/compute.ts`
- Test: `src/lib/dividends/compute.test.ts`

**Interfaces:**
- Consumes: `HoldingRow` (Task 2), `DividendEvent` (Task 6).
- Produces:
  ```ts
  export type Frequency = "Monthly" | "Quarterly" | "Semiannual" | "Annual" | "Irregular";
  export type ReceivedDividend = { accountId: string; symbol: string; payDate: string; amount: number };
  export type DividendRow = HoldingRow & {
    annualPerShare: number | null; frequency: Frequency | null; yield: number | null;
    yieldOnCost: number | null; estAnnualIncome: number | null; received12m: number;
  };
  export const DIVIDEND_KINDS: PositionKind[] = ["stock", "etf", "mutual_fund"];
  export function buildDividendRows(rows: HoldingRow[], events: DividendEvent[], received: ReceivedDividend[], today: string): DividendRow[];
  export type DividendSort = "income" | "yield" | "yoc";
  export function parseDividendSort(v: string | undefined): DividendSort; // default "income"
  export function sortDividendRows(rows: DividendRow[], sort: DividendSort): DividendRow[]; // desc, nulls last
  export type YearTotals = { lastYear: { year: number; received: number }; thisYear: { year: number; received: number; projectedRest: number }; nextYear: { year: number; projected: number } };
  export function yearTotals(rows: DividendRow[], events: DividendEvent[], received: ReceivedDividend[], today: string): YearTotals;
  ```

- [ ] **Step 1: Write failing tests** with `today = "2026-12-01"`:
  - Rows of kind `option`/`future`/`bond` are excluded.
  - Quarterly events of 0.25 within the last 365 days → `annualPerShare 1.0`, `frequency "Quarterly"`; with 100 units, price 50, cost basis 4000 → `estAnnualIncome 100`, `yield 0.02`, `yieldOnCost 0.025`. An event dated 2025-11-30 (more than 365 days before today) is not counted.
  - Frequency from event count: 12→Monthly, 4→Quarterly, 2→Semiannual, 1→Annual, 3→Irregular, 0→null with all dividend fields null.
  - Cost basis null → `yieldOnCost null`.
  - Same symbol in accounts a1 and a2; received rows only for a1 → a1 row `received12m` = its sum, a2 row `0` (Review Focus 3).
  - `sortDividendRows(…, "yield")` puts null-yield rows last.
  - `yearTotals`: received in 2025 sums to `lastYear.received`; 2026 pay dates ≤ today to `thisYear.received`; a quarterly holding with last-12-month ex-dates 2025-12-15, 2026-03-15, 2026-06-15, 2026-09-15 contributes only the 2025-12-15 event shifted to 2026-12-15 to `projectedRest` (0.25 × units); `nextYear.projected` = sum of `estAnnualIncome`.
- [ ] **Step 2:** `npx vitest run src/lib/dividends/compute.test.ts` → FAIL.
- [ ] **Step 3:** Implement `compute.ts`. "Last 365 days" = `exDate > addDays(today, -365) && exDate <= today`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: dividend yield, income, and yearly totals`.

### Task 8: Dividends view

**Files:**
- Create: `src/components/holdings/dividends-table.tsx`, `src/components/holdings/dividend-summary.tsx`, `src/lib/data/dividends.ts`
- Modify: `src/app/(app)/holdings/page.tsx`

**Interfaces:**
- Consumes: Tasks 2, 3, 7.
- Produces:
  ```ts
  // src/lib/data/dividends.ts
  export function loadDividendData(supabase: Supabase, accountIds: string[], symbols: string[], today: string):
    Promise<{ events: DividendEvent[]; received: ReceivedDividend[]; refreshedAt: string | null }>;
  export function DividendSummary(props: { totals: YearTotals }): JSX.Element;
  export function DividendsTable(props: { groups: { key: string; label: string; detail: string | null; rows: DividendRow[] }[]; showAccount: boolean; showGroupHeaders: boolean; sortHref: (s: DividendSort) => string; sort: DividendSort }): JSX.Element;
  ```

- [ ] **Step 1:** `loadDividendData`: `dividend_events` for symbols with `ex_date >= today − 730`; `dividends` for account ids with `pay_date >= Jan 1 of last year`; `refreshedAt` = max `dividend_symbols.refreshed_at` for those symbols. Convert numerics with `Number()`.
- [ ] **Step 2:** `DividendSummary`: three `Card`s in a responsive grid: "{lastYear} received" (exact figure); "{thisYear}" showing received + "est." remaining (muted) and their total; "{nextYear} est." (muted). All `tabular-nums`.
- [ ] **Step 3:** `DividendsTable`: columns Holding, (Account), Shares, Price, Annual div/share, Frequency, Yield, Yield on cost, Est. annual income, Received (12 mo). Yield, Yield on cost and Est. annual income headers are links from `sortHref`, with an arrow on the active one. Group header rows show subtotals for Est. annual income and Received. `—` for nulls. Reuse `Instrument` from `holdings-table.tsx` (export it).
- [ ] **Step 4:** Page: when `view === "dividends"`, build rows → `buildDividendRows` → group with `groupRows` → sort rows inside each group with `sortDividendRows`; render `DividendSummary` above the card, and below the table a muted note: "Estimates assume current shares and the last 12 months of payouts. Dividend data refreshed {date}." (or "not yet loaded" when null).
- [ ] **Step 5:** Verify: `npx tsc --noEmit && npm run lint && npm test && npm run build`. In the browser pane, `/holdings?view=dividends` renders with each Group by option and each sort; with no `dividend_events` the table shows `—` and the note says data isn't loaded yet.
- [ ] **Step 6:** Commit `feat: holdings dividends view`.

### Task 9: Whole-branch verification

- [ ] **Step 1:** `npm test && npx tsc --noEmit && npm run lint && npm run build` → all pass; paste the summary lines.
- [ ] **Step 2:** In the browser pane, click through Dashboard, Holdings (both views × three groupings), Cash flows, and Settings (via the avatar), at desktop and 375px widths. Save screenshots to the scratchpad.
- [ ] **Step 3:** Update `CLAUDE.md` Layout: `src/lib/dividends/`, `src/lib/holdings/groups.ts`, top nav replaces sidebar; add `TIINGO_API_KEY` usage note for dividends. Commit `docs: note dividends and top nav in CLAUDE.md`.
