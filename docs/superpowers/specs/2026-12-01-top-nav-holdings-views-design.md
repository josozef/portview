# Top nav, unified holdings table, and dividend view

Date: 2026-12-01 · Status: draft for approval

## Intent

Joe wants Holdings to be the place to (1) see every position in one wide table,
sliced by account or by portfolio ("Safe" = Fidelity accounts, "Risky" = Schwab
accounts), and (2) find the best dividend positions and see yearly dividend
totals, past and projected, the way Fidelity's income view does. The sidebar is
eating horizontal space, so the nav moves to the top.

## Goals

1. **Horizontal top nav** for all signed-in pages: logo, Dashboard / Holdings /
   Cash flows links, avatar on the right opening a menu with Settings and Sign out.
2. **Holdings uses the full window width.**
3. **One holdings table** (no per-account cards) with **Group by: None / Account /
   Portfolio**, rendered as sub-group header + subtotal rows inside the table.
4. **View switcher: Detailed / Dividends.** Detailed is today's columns, unchanged.
5. **Dividends view**: per-holding yield and expected income to rank positions,
   plus yearly totals (actual received for past years, projected for the
   rest of this year and next year).

## Non-goals

- No trade history, no lot tracking. Past "received" comes only from broker
  dividend transactions.
- No dividend data for options, futures, cash equivalents or bonds.
- No paid market-data plan; stay within Tiingo's free tier.
- Mobile nav polish beyond "works and doesn't overflow".

## Anti-goals

- Projections presented as if they were received cash. Estimated numbers are
  always labeled as estimates.
- A second "portfolio" concept alongside the existing account group.

## Constraints (from the project)

- Next.js 16 App Router, Server Components, shadcn/ui, Tailwind v4 (see CLAUDE.md).
- Every new table: RLS; shared market tables are service-role-written and
  authenticated-readable (like `benchmark_prices`).
- App must still render without Supabase env vars; the avatar menu hides
  Sign out when Supabase is not configured (as the current button does).
- Tiingo free tier: roughly 50 requests/hour, 1,000/day, 500 unique symbols/month.

## Approaches considered

- **A. Tiingo only**: per-share dividends × current shares for both past and
  future. Simple, but past years are wrong for anything bought or sold recently.
- **B. SnapTrade only**: store the `DIVIDEND` transactions the sync already
  downloads. Exact past totals, but no yield, no forward estimate for new
  positions, nothing for manual accounts.
- **C. Both (chosen by Joe)**: SnapTrade dividend transactions for actual
  received; Tiingo per-share history for yield, yield on cost and projections.

## Design

### 1. Top nav (`src/components/layout/`)

- `AppShell` becomes a column: sticky top `header` (border-b, `bg-background`),
  then `main`. Left: `Logo`. Middle-left: nav links (horizontal, same active
  styling as today). Right: `UserMenu`.
- `nav-items.ts` drops Settings (it lives in the avatar menu). Rename
  `sidebar-nav.tsx` → `top-nav.tsx`.
- `UserMenu`: add shadcn `dropdown-menu` and `avatar`. The trigger is an avatar showing
  the user's initial (from the Supabase user's email); the menu shows the email,
  then **Settings** (link to `/settings`) and **Sign out** (the existing
  `signOut` server action in a form). The user is read in a Server
  Component under `Suspense` (dynamic data); fallback is a blank avatar.
- Mobile (< md): links scroll horizontally on a second row under the logo/avatar.
- Page width: `main` keeps `max-w-6xl` by default; pages can opt out. Holdings
  opts out and uses `max-w-none px-4 md:px-6`. Mechanism is the builder's call
  (e.g. a `wide` route group or a `PageContainer` component used per page).

### 2. Portfolio = existing `accounts.group_name`

- No schema change. In UI copy, "Group" becomes **Portfolio** everywhere
  (Settings accounts list, manual account form, dashboard filter).
- Accounts with no portfolio appear under **"Unassigned"** when grouping by portfolio.

### 3. Holdings page

- URL state: `?view=detailed|dividends` (default `detailed`) and
  `?group=none|account|portfolio` (default `account`). The old `?view=flat`
  maps to `group=none`.
- Controls above the table, right-aligned: two small segmented controls
  (links styled as a toggle group). One `Card` holds the table.
- Header line above the table: total value and as-of date (from the existing
  latest snapshots).
- Grouping is a pure function in `src/lib/holdings/` producing
  `{ key, label, rows, subtotal }[]` (single group when `none`), unit tested.
  Groups sort by market value, descending; rows inside them sort as they do today.
  An account's group header shows account cash (as the old card description did);
  a portfolio's header shows the summed value of its accounts.
- Table renders a full-width group header row (label + subtotal figures in the
  numeric columns) before each group's rows. The Account column shows when
  grouping is `none` or `portfolio`.
- Only included, non-archived accounts appear (same as today).

### 4. Dividend data

**4a. Actual received (SnapTrade)**

- New table `dividends`: `id`, `account_id`, `user_id`, `pay_date date`,
  `symbol text`, `amount numeric(20,6)` (signed as the broker reports; cash
  received is positive), `external_txn_id text`, `description`, `raw jsonb`,
  `unique (account_id, external_txn_id)`, composite FK `(account_id, user_id)` → accounts,
  RLS scoped to `auth.uid()`.
- Sync: transactions of type `DIVIDEND` are written with insert-if-absent,
  alongside flows (reinvestment `REI` rows are not counted, so a reinvested
  dividend is counted once). They remain "not flows" in the classifier.
- One-time history: add `accounts.dividends_loaded_at timestamptz`. If null,
  the sync fetches transactions from `asOfDate − 730 days` for that account
  (the same lookback as a first sync), stores dividends, then sets the column.
- Manual accounts have no received data; they show projections only.

**4b. Per-share history (Tiingo)**

- New shared tables: `dividend_events (symbol, ex_date, amount_per_share,
  primary key (symbol, ex_date))` and `dividend_symbols (symbol primary key,
  refreshed_at timestamptz, last_error text)`. Service-role write, authenticated read.
- Nightly, after benchmarks: collect distinct symbols from `positions` with
  kind in (stock, etf, mutual_fund); refresh any whose `refreshed_at` is null or
  older than 7 days, oldest first, **at most 40 per run**. Fetch Tiingo daily prices
  for the last 2 years and keep rows with `divCash > 0`. Per-symbol failures
  are recorded in `last_error` and don't fail the run.
- Amounts are not split-adjusted by Tiingo's `divCash`; the builder adjusts
  older events by later `splitFactor`s so per-share figures match current shares.

### 5. Dividend calculations (`src/lib/dividends/`, pure, unit tested)

Per holding (stock/ETF/mutual fund; others excluded from the view):

- **Annual dividend / share** = sum of per-share events with ex-date in the last 365 days.
- **Yield** = annual dividend per share ÷ price.
- **Yield on cost** = (annual dividend per share × units) ÷ cost basis (blank without cost basis).
- **Est. annual income** = annual dividend per share × units.
- **Received (12 mo)** = sum of `dividends` for that account + symbol over the last 365 days.
- **Frequency** label (Monthly / Quarterly / Semiannual / Annual / Irregular) from the event count in the last 365 days.

Yearly totals (summary row of tiles above the table, scoped to the current
grouping filter = all included accounts):

- **Last year, received**: sum of `dividends` with pay date in last calendar year.
- **This year**: received year-to-date + **projected rest of year**, shown as
  two parts. Projection: each holding's ex-dates from the last 12 months, shifted
  forward one year, that fall after today and on or before Dec 31, × that
  event's per-share amount × current units.
- **Next year, projected**: sum of est. annual income.
- Projected figures are labeled "est." and visually distinct (muted).

### 6. Dividends view table

Columns: Holding, (Account), Shares, Price, Annual div/share, Frequency,
Yield, Yield on cost, Est. annual income, Received (12 mo).
Default sort: est. annual income, descending; `?sort=yield|yoc|income`
via header links. Grouping works the same as in Detailed (group subtotals of
income and received). Holdings with no dividend history show "—" and sort last.
A note under the table states when dividend data was last refreshed, and that estimates
assume current shares and the last 12 months' payouts.

## Left to the builder

- How pages opt into full width.
- Toggle-group component choice (shadcn `toggle-group` or styled links).
- Exact SnapTrade field mapping for dividend symbol and amount (see
  `spikes/snaptrade` fixtures and `normalize.ts`).
- Store interface additions (`SyncStore`, fake store) for dividends.
