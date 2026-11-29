# Portfolio import and performance — design

Date: 2026-11-29 · Status: draft for Joe's approval

## 1. Intent

PortView needs to know what Joe holds today and what each account is worth, so he can make
asset-allocation and risk decisions and compare performance against popular benchmarks.

Joe does **not** want a trade-by-trade history. He wants:

- **Current positions and current account balances**, kept up to date automatically.
- **YTD performance now**, and **multi-year performance later**. Both are calculated purely
  from account values over time, after removing money he put in or took out.
- **Sharpe and Sortino ratios** as nice-to-haves. They come for free if we have daily values.

Who uses it: Joe, and possibly one friend later. It is not a product today, but it may become
one if it works, so nothing should make a later public launch need a rewrite.

Joe's accounts: Schwab (a long/short "risky" brokerage account with options plus a separate
futures account) and Fidelity (the "safe", unlevered accounts: IRA, Roth, rollover IRA). An HSA
also exists. His strategy will increasingly be options-based.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
1. Google sign-in, limited to an allowlist (Joe plus, later, one friend).
2. Each user connects their own SnapTrade personal key ("bring your own key").
3. A nightly sync stores, per account: today's value snapshot, current positions, and any new
   cash flows (deposits and withdrawals).
4. A one-time backfill on connect: about 1 year of daily account values and about 2 years of
   cash flows, so YTD 2026 works on day one.
5. Manual accounts (for Schwab futures, and any account SnapTrade can't see): Joe enters the
   account value, and optionally positions, whenever he likes.
6. Holdings page: current positions across accounts with market value and unrealized gain/loss,
   options included (underlying, call/put, strike, expiration).
7. Dashboard: total value, allocation by market value, account-value chart, and YTD and
   since-start time-weighted return compared against benchmarks.
8. A cash-flow review list, because broker transaction labels are unreliable (section 6.3).

**Later (designed for, not built in v1)**
- thinkorswim account-statement CSV upload for the futures account.
- Sharpe and Sortino ratios. The data needed is captured from v1.
- Annualized multi-year returns. These follow from the same daily series once more than a year exists.
- Delta-adjusted exposure for options. This needs Greeks, which nothing in v1 supplies.
- A shared commercial SnapTrade key if PortView ever opens to the public.

**Non-goals**
- Storing trade history or reconstructing holdings from trades.
- Storing past positions. Only the *current* positions are kept, and each sync replaces them.
  Account *values* are kept daily, forever.
- Intraday prices. End-of-day only.
- Placing trades. Tax lots. Multi-currency (USD only for now).

**Anti-goals: these would make it a failure even if it "works"**
- Anything that could place a trade. Broker links are requested read-only.
- A SnapTrade key stored in plain text, or ever sent to the browser.
- Double counting money market funds (section 6.2) or counting sweeps, dividends or interest as
  contributions. Either silently corrupts returns.
- Showing performance numbers without saying when they rest on estimated or stale data.

## 3. What the SnapTrade test showed (2026-11-29, Joe's real accounts)

A throwaway script (`spikes/snaptrade/` on Joe's Mac, not committed) read Joe's linked
accounts with his personal key, using SDK `snaptrade-typescript-sdk@13.4.13`.

| Question | Result |
|---|---|
| Accounts | 4 accounts across 2 connections (Schwab brokerage; Fidelity IRA, Roth, rollover IRA). No HSA linked yet. |
| Options | Yes. `instrument.kind = "option"` with `option_type`, `strike_price`, `expiration_date`, `multiplier` (100), `underlying`. `units`, `price` (per share), `cost_basis` (per share). |
| Futures | **No.** No futures account or positions. The Schwab brokerage only shows `SWEEP_IN`/`SWEEP_OUT` transactions described "Sweep from/to Futures". |
| Position market value | **Not provided.** Value must be computed as `units × price × multiplier`. |
| Account total | `net_value` matches cash + positions not flagged `cash_equivalent` exactly for 3 of 4 accounts and within 1.8% for the Roth, so `net_value` does **not** double count money market funds. |
| Money market | In the 3 Fidelity accounts, positions flagged `cash_equivalent: true` are *also* counted in cash. Naive cash + positions overstated value by 25–40%. |
| Balance history | `getAccountBalanceHistory` (free add-on, experimental): 365 daily points from 2025-11-29, including 2025-12-31. Labeled "estimated"; the latest point differed from `net_value` by 0–3%. Its magnitudes don't show the money market double count. One account has a 28% one-day move, presumably a deposit or transfer that the cash-flow import must explain. |
| Transactions | `getAccountTransactions`, paginated (1,000 per page), back to 2024-12-02. |
| Cash-flow labels | Unreliable. A `CONTRIBUTION` row was really a stock corporate action. `JRNLSEC` (shares journaled in) has units but $0 amount. Sweeps to/from futures are internal moves. |
| Personal key | No `registerSnapTradeUser`. Use `SnaptradeAuth.personalApiKey({clientId, consumerKey})` and omit `userId`/`userSecret`. Rate limit is 10 requests/min per account. |

## 4. Approaches considered

1. **SnapTrade with manual/CSV backup (chosen).** Free for personal keys. Covers Schwab and
   Fidelity, options included, plus daily value history for backfill. Futures aren't covered,
   so they go through the manual path.
2. **Plaid Investments.** Clean option fields and IRA/HSA support, but no futures type at all,
   and real accounts need a paid plan plus approval. Rejected.
3. **Schwab Trader API plus Fidelity CSV.** Free and official, but no futures either, a forced
   re-login every 7 days, and Fidelity would be fully manual. Rejected.

CSV-only was folded into option 1 as the fallback. On its own it would give monthly data at
best and depend on Joe remembering to upload.

## 5. Decisions Joe made

- SnapTrade, with manual/CSV as the backup.
- Each user brings their own SnapTrade personal key, entered like a connector in settings.
- Google sign-in is required before any real broker connection reaches the deployed app.
- End-of-day pricing only.
- For options, market value and unrealized gain/loss are enough for now. Delta exposure comes later.
- Futures are a small part of the strategy. Periodic manual entry or CSV upload is fine, and the
  noise between updates gets absorbed into the account values.
- Current positions only. No position history.

## 6. Design

### 6.1 Data model (replaces the scaffold's ledger)

The merged scaffold derives holdings from a `transactions` ledger. That model needs full trade
history, which is a non-goal. It holds no real data, so a new migration **drops**
`transactions`, the `holdings` view, `asset_prices` and `portfolios`, and their enum types,
and replaces them with the tables below. Every table gets RLS through `auth.uid()`, per CLAUDE.md.
Money columns are `numeric`.

- **`allowed_emails`** (`email` primary key). Read only by the auth hook. No client access.
- **`provider_connections`**: one per user per provider.
  `id, user_id, provider ('snaptrade'), client_id, consumer_key_ciphertext, key_type ('personal'|'commercial'),
  status ('active'|'error'|'disabled'), last_synced_at, last_error, created_at`.
  The ciphertext column is never selectable by the `authenticated` role. Use a view or column
  grants that expose everything except the ciphertext.
- **`accounts`**:
  `id, user_id, connection_id (null for manual), external_account_id, institution, display_name,
  account_type ('brokerage'|'ira'|'roth'|'hsa'|'futures'|'other'), source ('snaptrade'|'manual'|'csv'),
  group_name (e.g. "Safe", "Risky"; nullable), include_in_totals bool default true,
  first_tracked_on date, archived_at`.
  Unique on `(connection_id, external_account_id)`.
- **`account_snapshots`**: one per account per day. This is the only history kept.
  `account_id, as_of_date, total_value, cash_value, source ('sync'|'backfill'|'manual'|'csv'),
  is_estimated bool, created_at`. Primary key `(account_id, as_of_date)`. A later write for
  the same day replaces the earlier one, except that a `backfill` row never overwrites a `sync` row.
- **`positions`**: current positions only. Each sync deletes and reinserts an account's rows
  in one transaction.
  `account_id, symbol, description, kind ('stock'|'etf'|'mutual_fund'|'bond'|'option'|'future'|'cash_equivalent'|'other'),
  units (signed; negative = short), price, multiplier default 1, market_value, cost_basis_total,
  currency, as_of, underlying_symbol, option_type ('call'|'put'), strike, expiration_date,
  raw jsonb`.
  `market_value = units × price × multiplier` and `cost_basis_total = units × cost_basis × multiplier`,
  both stored at write time. These aren't derived *totals* across rows, so storing them doesn't
  break the "no stored derived totals" convention; it keeps reads simple.
- **`cash_flows`**: money in or out of an account, which is the only thing return math subtracts.
  `id, account_id, flow_date, amount (signed: + into account), kind ('deposit'|'withdrawal'|'transfer_in'|'transfer_out'|'securities_in'|'securities_out'|'internal'),
  status ('auto'|'confirmed'|'ignored'|'needs_review'), external_txn_id, description, raw jsonb`.
  Unique on `(account_id, external_txn_id)` so re-syncs are idempotent.
- **`benchmark_prices`** (`symbol, price_date, adj_close`) and **`risk_free_rates`**
  (`rate_date, annual_rate`). Shared reference data, readable by signed-in users, written by the
  service role only.
- **`sync_runs`**: `id, connection_id, started_at, finished_at, status, accounts_synced, error`. For
  debugging and for a "last synced" badge.

Allocation is computed at read time from `positions`. Each user's default benchmark list is a
constant in code for v1: SPY, QQQ, AGG, and a 60/40 SPY/AGG blend. *(My call. Easy to change.)*

### 6.2 Snapshot rules

- `total_value` = SnapTrade account `net_value` (the broker's number is the truth).
- `cash_value` = sum of balance `cash`. Positions with `cash_equivalent: true` are stored with
  `kind = 'cash_equivalent'` and **excluded** when summing position values, because they're
  already in cash.
- Allocation buckets: cash (cash plus cash equivalents), equities (stock, ETF, ADR, equity funds),
  bonds, options (net market value; short options are negative), futures, other.
  *(My call: classify mutual funds and ETFs as equity unless the instrument description or a small
  override table says bond. Good enough for v1; refine later.)*
- Sanity check: if `net_value` and cash + non-cash-equivalent positions differ by more than 2%, log it on the `sync_runs` row (still use `net_value`).
- `as_of_date` is the US market date the data reflects, in America/New_York. That's the
  previous trading day when the sync runs before the open.

### 6.3 Cash-flow classification

Transactions are only read to find flows. They are not stored otherwise.

| SnapTrade type / pattern | Treatment |
|---|---|
| `CONTRIBUTION`, `DEPOSIT`, `TRANSFER_IN`/`WITHDRAWAL`, `TRANSFER_OUT`, ACH/wire | flow, `status = needs_review` if the description looks like a security name rather than a cash movement; otherwise `auto` |
| `JRNLSEC` and other security transfers in/out | flow valued at `units × price` on that date (from the transaction price, otherwise the account's position price, otherwise the EOD provider's close). If it still can't be priced, `needs_review` with amount null, and return figures for any range containing it are hidden behind "1 transfer needs a value" until the user fills it in. |
| `SWEEP_IN`/`SWEEP_OUT` "from/to Futures" | `kind = 'internal'`. Counts as a flow for each account, but a portfolio-level return pairs it with the futures account and nets it to zero. If no futures account is tracked, it's a real flow for the brokerage account. |
| Other sweeps (to/from bank sweep, money market) | ignored (internal to the account) |
| `BUY`, `SELL`, options open/close/expiration, `DIVIDEND`, `REI`, `INTEREST`, `FEE`, `SPLIT`, `ADJUSTMENT` | ignored. They're part of return, not flows. |
| anything unrecognized that moves cash with no instrument | `needs_review` |

A **Cash flows** page lists `needs_review` and `auto` rows from the last 90 days. Joe can
confirm, edit the amount or date, or ignore each one. Return math uses `auto`, `confirmed` and
`needs_review` rows (treating `needs_review` amounts as given), and the dashboard shows a "N flows
need review" badge until they're cleared. *(My call: count unreviewed flows rather than drop
them, because a missed deposit inflates returns more visibly than a mislabeled one.)*

### 6.4 Sync

- **Nightly:** a Vercel Cron (Hobby allows one run per day) calls `/api/cron/sync` at
  10:30 UTC (5:30 AM ET), protected by `CRON_SECRET`. For each active connection it decrypts
  the key, then for each account fetches positions, balances, and transactions since the last
  sync minus 7 days (overlap catches late postings). It upserts the account list, snapshot,
  positions and flows, then writes a `sync_runs` row. About 3 calls per account fits the
  10/min per-account limit, and accounts are processed one after another.
- **On connect / "Sync now":** the same code path, plus the backfill on first connect.
- **Backfill (first connect only):** `getAccountBalanceHistory` gives `account_snapshots` with
  `source = 'backfill', is_estimated = true`. Transactions since the first history date give
  `cash_flows`. If the add-on is disabled, the settings page tells the user to enable it
  (free) and offers manual entry of a December 31 value per account instead.
- **Failure handling:** a failed connection sets `status = 'error'` and `last_error`, and the
  dashboard shows a banner with a "Reconnect" link (a new SnapTrade portal URL with `reconnect`).
  Snapshots are never fabricated for missing days. The return engine carries the last value
  forward (6.7).
- **Joining backfill to live data:** the first `sync` snapshot after a backfill gets no daily
  return. The engine treats the step from the last backfill point to the first sync value as a
  re-baseline rather than a gain or loss, because the history is 0–3% off the broker's real value.
  *(My call: this throws away one day of real return to avoid booking a 1–3% artificial one.)*

### 6.5 Connecting a key (settings page)

1. The user pastes their SnapTrade Client ID and Consumer Key. The server validates them with
   `apiStatus.check()` plus a `listAllUserAccounts` call, encrypts the consumer key and stores it.
2. "Link a brokerage" calls `loginSnapTradeUser({ connectionType: "read" })` on the server and
   redirects to the portal URL, which expires in 5 minutes. The return URL lands back on settings,
   which triggers a sync plus backfill.
3. The accounts list shows each account with institution, type, group, an "include in totals"
   toggle, and last synced time. A "Disconnect" action deletes the key; the snapshots stay.

The provider sits behind a small interface (`listAccounts`, `getPositions`, `getBalances`,
`getTransactions`, `getValueHistory`, `getConnectUrl`). That keeps the commercial-key mode
(`userId`/`userSecret`), and possibly other providers, a later addition rather than a rewrite.

### 6.6 Manual accounts (futures)

- Create an account with `source = 'manual'` and a type (Joe's Schwab futures account: `futures`, group "Risky").
- An "Update value" form takes a date, total value (net liquidation), and optional cash. It writes
  an `account_snapshots` row with `source = 'manual'`.
- An optional positions editor (symbol, kind, units, price, multiplier, cost basis, expiration)
  replaces that account's `positions`.
- Flows for a manual account: the paired sweep flows from the Schwab brokerage are mirrored
  automatically (an equal and opposite `internal` flow on the futures account), and the user can
  add others by hand.
- Between updates, the account's value is carried forward as **last entered value + counted flows
  since then**, so a sweep into or out of futures doesn't look like a gain or loss. The market move
  between updates lands on the day a new value is entered. Joe accepts this.
- **Later:** a thinkorswim Account Statement CSV upload that parses the futures cash balance and
  futures positions sections into the same tables.

### 6.7 Performance method

- **Daily return per account:** Modified Dietz for one day, with the flow weighted mid-day:
  `r_t = (V_t − V_{t−1} − F_t) / (V_{t−1} + 0.5·F_t)`, where `V` is `total_value` and `F_t` is the
  sum of that day's counted flows. Days with no snapshot carry `V` forward: for synced accounts, the last value (with that day's
  flows rolled to the next snapshot day); for manual accounts, last value + flows since (6.6). If the denominator is ≤ 0 (e.g. a new account's first funding),
  that day is skipped.
- **Portfolio-level (all included accounts or a group):** sum `V` and `F` across accounts first,
  then apply the same formula. `internal` flows whose pair is also included cancel out.
- **Period return (YTD, since start, any range):** chain-link: `Π(1 + r_t) − 1`. This is the
  time-weighted return, which is what benchmarks are compared against.
- **Dollar gain:** `V_end − V_start − ΣF`.
- **Annualized (later, for ranges over 1 year):** `(1 + R)^(365/days) − 1`.
- **Benchmarks:** the same range's return from `adj_close` (total return), chain-linked
  identically. The 60/40 blend is rebalanced daily.
- **Sharpe / Sortino (later):** from daily excess returns over trading days,
  `excess_t = r_t − rf_t/252`. Sharpe = `mean(excess)/stdev(excess) × √252`. Sortino uses downside
  deviation, `sqrt(mean(min(excess,0)²))`, in the denominator. Shown only once 60 or more trading
  days exist, labeled "short history" under 1 year, and noted when the window includes `is_estimated` backfill.
- Any figure whose window includes estimated backfill, or manual values older than 7 days, shows
  a small "includes estimated data" note.

### 6.8 Market data

- **Benchmarks:** end-of-day adjusted closes for SPY, QQQ, AGG from a free EOD source
  *(builder's choice; Tiingo's free tier is the suggestion)*, fetched by the same nightly cron,
  with a one-time backfill to 2024-12-01.
- **Risk-free rate:** FRED series `DTB3` (3-month T-bill), fetched nightly with a free API key.
- Position prices come from the broker. PortView doesn't price positions itself.

### 6.9 Authentication and security

- **Google sign-in** through Supabase Auth (Google provider). A sign-in page, an auth callback
  route, and a sign-out action. `src/proxy.ts` redirects signed-out users to sign-in for all app routes.
- **Allowlist:** a Supabase "before user created" auth hook rejects any email not in `allowed_emails`.
  The proxy also denies a session whose email isn't allowed, which covers users created before the hook.
- **RLS** on every user table, scoped through `accounts.user_id` / `provider_connections.user_id`.
  Views use `security_invoker = true`.
- **Key encryption:** AES-256-GCM in application code, using `PORTVIEW_ENCRYPTION_KEY`
  (32 random bytes, a server-only Vercel env var). Each value stores a random IV and auth tag
  alongside the ciphertext. Decryption happens only in server code (cron and server actions).
  *(My call over Supabase Vault: it's simpler and portable, and the key never sits in the same
  place as the data.)*
- **Service role key:** server-only, used by the cron and backfill. Never `NEXT_PUBLIC_`.
- **Read-only broker links:** `connectionType: "read"` on every portal URL.
- The app still builds and renders without Supabase env vars (existing `isSupabaseConfigured`
  behavior); the sync route returns 503 when they're missing.

### 6.10 Pages

- **Sign in.** One "Continue with Google" button.
- **Dashboard.** Total value, today's change, YTD return vs benchmarks (a small table), a value
  chart (YTD / 1Y / all), allocation by bucket, banners for sync errors and flows needing review.
  A group filter: All / Safe / Risky.
- **Holdings.** Positions across accounts, grouped by account or flattened, with columns for symbol,
  description, units, price, market value, cost basis, unrealized $ and %, and weight. Options show
  underlying, C/P, strike, expiration and days to expiration. Use `text-gain`/`text-loss` and `tabular-nums`.
- **Cash flows.** The review list from 6.3.
- **Settings → Connections.** Key entry, link brokerage, accounts list, manual accounts, update value.
- The existing **Transactions** page and nav item are removed (no ledger).

## 7. Setup Joe does by hand (before step 1)

None of these exist yet. The plan should give step-by-step instructions for each, in this order:

1. Create the Supabase project (free tier) and set `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and the server-only secret key in Vercel and `.env.local`.
2. Create a Google OAuth client (Google Cloud console) and enable the Google provider in Supabase.
3. Enable the "before user created" auth hook in the Supabase dashboard, pointing at the function the migration creates.
4. Generate `PORTVIEW_ENCRYPTION_KEY` and `CRON_SECRET` and add them to Vercel.
5. Get free Tiingo and FRED API keys and add them to Vercel.
6. In the SnapTrade dashboard, keep the balance-history add-on enabled.

Vercel is on the Hobby plan (one cron run per day; keep each sync invocation within the function time limit).

## 8. Build order

1. Auth: Google sign-in, allowlist hook, route protection.
2. Migration: drop the ledger schema, create the section 6.1 tables with RLS; update `src/types/database.ts`.
3. Connections settings, key encryption, SnapTrade provider, sync + backfill, nightly cron.
4. Holdings page from `positions`.
5. Cash-flow classification + review page.
6. Benchmarks + risk-free fetch; performance engine; dashboard.
7. Manual accounts (futures), including mirrored sweep flows.
8. Later: thinkorswim CSV import, Sharpe/Sortino, annualized returns, delta exposure.

## 9. Left to the builder

- EOD benchmark provider and its client.
- Exact SnapTrade transaction-type list for the classifier (start from the types seen in section 3
  and log unknown types).
- Chart library (pick something small that works with React 19; shadcn's chart component is fine).
- Test runner choice (the repo has none). At minimum, unit-test the return engine and the classifier.
- Exact cron time, if SnapTrade's daily refresh for Joe's brokers turns out to land later.
