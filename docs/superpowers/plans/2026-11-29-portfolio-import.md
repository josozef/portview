# Portfolio Import and Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace PortView's transaction ledger with SnapTrade-synced account snapshots, current positions and cash flows. Add Google sign-in, a holdings page, a cash-flow review page, manual (futures) accounts, and a dashboard with time-weighted returns vs benchmarks.

**Architecture:** Pure TypeScript modules do the logic that matters: SnapTrade mapping, flow classification, the return engine, allocation and crypto. Each is unit-tested with Vitest. A sync service talks to the provider through a `PortfolioProvider` interface and to the database through a `SyncStore` interface, so it can be tested with fakes. Next.js server components and server actions read and write Supabase under RLS. One nightly Vercel Cron route runs the sync and the market-data fetch with the service-role key.

**Tech Stack:** Next.js 16.4 (App Router, `src/proxy.ts`), TypeScript strict, Tailwind v4, shadcn/ui, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), `snaptrade-typescript-sdk@13.4.13`, Vitest, Node `crypto` (AES-256-GCM).

**Spec:** `docs/superpowers/specs/2026-11-29-portfolio-import-design.md`. Read it before any task; section numbers below (§) refer to it.

## Global Constraints

- Next.js 16: middleware is `src/proxy.ts`; `cookies()`, `headers()` and `params` are async. Read `node_modules/next/dist/docs/` before using route handlers, server actions or redirects.
- Every table: RLS enabled, policies scoped to `(select auth.uid())`. Views `security_invoker = true`. Money and quantities are `numeric`.
- Schema changes go in a new timestamped file in `supabase/migrations/`. Update `src/types/database.ts` by hand to match.
- Create Supabase clients per request; never at module scope.
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` reach the browser. `SUPABASE_SECRET_KEY`, `PORTVIEW_ENCRYPTION_KEY`, `CRON_SECRET`, `TIINGO_API_KEY` and `FRED_API_KEY` are server-only; import their readers only from files that start with `import "server-only";`.
- The app must build and render with no env vars set. `isSupabaseConfigured` gates the proxy and pages; the cron route returns 503 when env is missing.
- Use `text-gain` / `text-loss` for signed values and `tabular-nums` for numeric columns.
- SnapTrade: personal key auth, `SnaptradeAuth.personalApiKey({ clientId, consumerKey })`, with no `userId`/`userSecret`. Every portal link uses `connectionType: "read"`. Process accounts sequentially (10 requests/min per account).
- Dates: `as_of_date` and `flow_date` are US market dates in `America/New_York`, stored as `date`.
- USD only.

## Prerequisites (Joe, by hand; spec §7)

Tasks 1–3 and every pure-logic task can be built and unit-tested without these. Manual end-to-end checks in tasks 1, 2, 7 and later need: a Supabase project with env vars in `.env.local` and Vercel, the Google provider enabled, and (after Task 2's migration is pushed) the before-user-created hook pointed at `public.hook_before_user_created`. `PORTVIEW_ENCRYPTION_KEY` comes from `openssl rand -base64 32`, and `CRON_SECRET` from `openssl rand -hex 32`. Tiingo and FRED keys are needed for Task 11. Task 1 writes these steps into `docs/setup.md`.

## Review Focus

1. **A day with two syncs, or a re-run of the nightly cron.** Snapshots upsert on `(account_id, as_of_date)` and flows on `(account_id, external_txn_id)`, so nothing is duplicated. Test in Task 6 (`resync is idempotent`).
2. **Account with a short option worth more than the rest, or a negative-value position.** Allocation percentages still sum to 100% of total value, and the options bucket is negative. Test in Task 12 (`negative options bucket`).
3. **A brand-new account whose first snapshot is its funding deposit** (`V_{t−1}` = 0). That day is skipped, and the return isn't Infinity or NaN. Test in Task 10 (`skips non-positive denominator`).
4. **SnapTrade key revoked or connection disabled mid-sync.** The connection is marked `error` with the message, other connections still sync, and no snapshot is written for the failed accounts. Test in Task 6 (`one failing connection does not stop others`).
5. **An account the user archived or excluded from totals that still has internal sweep flows.** The sweep no longer cancels and counts as an external flow for the included account. Test in Task 10 (`unpaired internal flow counts as external`).

---

### Task 1: Test runner, Google sign-in, route protection

**Files:**
- Modify: `package.json` (add `vitest`, `server-only`; script `"test": "vitest run"`)
- Create: `vitest.config.ts` (alias `@` → `src`, environment `node`)
- Create: `src/lib/auth/paths.ts`, `src/lib/auth/paths.test.ts`
- Modify: `src/lib/supabase/proxy.ts` (redirect signed-out users)
- Create: `src/app/sign-in/page.tsx`, `src/app/auth/callback/route.ts`, `src/app/auth/actions.ts`
- Modify: `src/components/layout/app-shell.tsx` (sign-out button)
- Create: `docs/setup.md` (spec §7 steps 1–6, written for Joe)

**Interfaces:**
- Produces: `isPublicPath(pathname: string): boolean`, `signInWithGoogle(): Promise<void>` and `signOut(): Promise<void>` (server actions in `src/app/auth/actions.ts`)

- [ ] **Step 1: Install and configure Vitest.** `npm i -D vitest` and `npm i server-only`. Add the script and config. Run `npm test`. Expected: "No test files found" (exit code may be 1; that's fine).
- [ ] **Step 2: Write failing test `paths.test.ts`**

```ts
expect(isPublicPath("/sign-in")).toBe(true);
expect(isPublicPath("/auth/callback")).toBe(true);
expect(isPublicPath("/api/cron/sync")).toBe(true); // protected by CRON_SECRET instead
expect(isPublicPath("/dashboard")).toBe(false);
expect(isPublicPath("/")).toBe(false);
```

- [ ] **Step 3: Run `npx vitest run src/lib/auth`.** Expected: FAIL, module not found.
- [ ] **Step 4: Implement `isPublicPath`** with prefixes `/sign-in`, `/auth/`, `/api/cron/`.
- [ ] **Step 5: Run the test.** Expected: PASS.
- [ ] **Step 6: Protect routes.** In `updateSession`, after `getClaims()`, if there are no claims and `!isPublicPath(pathname)`, redirect to `/sign-in`. Copy the refreshed cookies onto the redirect response. If signed in and on `/sign-in`, redirect to `/dashboard`. Keep the early return when Supabase isn't configured.
- [ ] **Step 7: Sign-in flow.** `signInWithGoogle` calls `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback` } })` and redirects to `data.url`. `origin` comes from `(await headers()).get("origin")`. The callback route calls `exchangeCodeForSession(code)` and redirects to `/dashboard`. On error, it redirects to `/sign-in?error=` with the message, and the page shows that message (an allowlist rejection arrives this way). The sign-in page is one card with a "Continue with Google" button. `signOut` calls `auth.signOut()` and redirects to `/sign-in`.
- [ ] **Step 8: Verify.** `npm run lint && npx tsc --noEmit && npm run build`, all passing with no env vars. With env set: `/dashboard` redirects to `/sign-in`, and Google sign-in lands on `/dashboard`.
- [ ] **Step 9: Commit** `feat: Google sign-in and route protection`.

### Task 2: Replace the ledger schema

**Files:**
- Create: `supabase/migrations/20261129000000_snapshots_schema.sql`
- Modify: `src/types/database.ts` (rewrite to the new tables), `supabase/seed.sql` (empty it, or seed `allowed_emails` with a placeholder comment)
- Delete: `src/lib/data/sample.ts`, `src/app/(app)/transactions/`, `src/components/holdings-table.tsx` (replaced in Task 8)
- Modify: `src/components/layout/nav-items.ts` (Dashboard, Holdings, Cash flows `/cash-flows`, Settings `/settings`)
- Modify: `src/app/(app)/dashboard/page.tsx`, `src/app/(app)/holdings/page.tsx` (empty-state placeholders until Tasks 8 and 12)
- Modify: `src/app/(app)/layout.tsx` (allowlist check)

**Interfaces:**
- Produces, as tables and columns exactly as spec §6.1: `allowed_emails`, `provider_connections`, `accounts`, `account_snapshots`, `positions`, `cash_flows`, `benchmark_prices`, `risk_free_rates`, `sync_runs`. Also:
  - `accounts.linked_account_id uuid null references accounts(id)`, set on a manual futures account to the brokerage account whose sweeps it mirrors (§6.6). *(Plan decision: the spec says "mirrored automatically" but names no pairing column.)*
  - `account_snapshots.is_rebaseline boolean not null default false`, which marks the first `sync` row after a backfill (§6.4).
  - `cash_flows.amount` is nullable (an unpriced securities transfer, §6.3).
  - View `provider_connections_public` (`security_invoker`) with every column except `consumer_key_ciphertext`. The `authenticated` role gets no `select` on the base table's ciphertext column; use a column-level grant on the other columns.
  - Function `public.hook_before_user_created(event jsonb) returns jsonb`. It returns `'{}'` if `lower(event->'user'->>'email')` is in `allowed_emails`; otherwise `{"error":{"message":"This app is invite-only.","http_code":403}}`. Grant execute to `supabase_auth_admin`; revoke from `public, anon, authenticated`. `allowed_emails` is readable only by `supabase_auth_admin`.
  - Function `public.current_user_is_allowed() returns boolean`, `security definer`, `stable`.
  - Enum types: `account_type`, `account_source`, `snapshot_source`, `position_kind`, `flow_kind`, `flow_status`, `connection_status`, with the values from §6.1.

- [ ] **Step 1: Write the migration.** Drop `holdings`, `transactions`, `asset_prices`, `portfolios`, `transaction_type`, `asset_class`. Create the objects above. RLS: user tables check `user_id = (select auth.uid())`, directly or via `accounts`. `benchmark_prices` and `risk_free_rates` get `select` for `authenticated` only. Indexes: `account_snapshots (account_id, as_of_date)` as the primary key, `cash_flows (account_id, flow_date)`, `positions (account_id)`.
- [ ] **Step 2: Rewrite `src/types/database.ts`** to match. Keep the `Tables<>`/`Views<>` helpers, and add `Enums<>`.
- [ ] **Step 3: Allowlist guard.** In `(app)/layout.tsx`, when Supabase is configured, call `rpc("current_user_is_allowed")`. If it returns false, call `signOut()` and redirect to `/sign-in?error=invite-only`.
- [ ] **Step 4: Remove ledger UI** and point the pages at empty states ("Connect an account in Settings").
- [ ] **Step 5: Verify.** `npm run lint && npx tsc --noEmit && npm run build` all pass. Then `npx supabase db push` to Joe's project (after prerequisites), and in the SQL editor, as an authenticated test user, confirm `select consumer_key_ciphertext from provider_connections` fails with a permission error.
- [ ] **Step 6: Commit** `feat: snapshot schema replaces transaction ledger`.

### Task 3: Secret encryption

**Files:** Create `src/lib/crypto/secrets.ts`, `src/lib/crypto/secrets.test.ts`

**Interfaces:**
- Produces: `encryptSecret(plain: string, keyB64: string): string` and `decryptSecret(token: string, keyB64: string): string`. The token format is `v1.<iv b64>.<tag b64>.<ciphertext b64>`. Also `getEncryptionKey(): string`, which reads `PORTVIEW_ENCRYPTION_KEY` and throws if it's missing or not 32 bytes after base64 decode. The file starts with `import "server-only"`. In tests, mock `server-only` with `vi.mock("server-only", () => ({}))`.

- [ ] **Step 1: Write failing tests:** round trip returns the input; two encryptions of the same input differ; a tampered ciphertext byte makes `decryptSecret` throw; a 16-byte key throws `/32 bytes/`.
- [ ] **Step 2: Run `npx vitest run src/lib/crypto`.** Expected: FAIL.
- [ ] **Step 3: Implement** with `createCipheriv("aes-256-gcm", key, iv)` and a 12-byte random IV.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: AES-256-GCM secret encryption`.

### Task 4: SnapTrade provider and normalization

**Files:**
- Create: `src/lib/providers/types.ts`, `src/lib/providers/snaptrade/client.ts`, `src/lib/providers/snaptrade/normalize.ts`, `src/lib/providers/snaptrade/normalize.test.ts`
- Create: `src/lib/providers/snaptrade/__fixtures__/*.json`, small hand-written fixtures in the shapes recorded in spec §3 (no real account data)
- Modify: `package.json` (`snaptrade-typescript-sdk@13.4.13`)

**Interfaces:**
- Produces (`types.ts`):

```ts
export type ProviderAccount = { externalId: string; institution: string | null; displayName: string; rawType: string; accountType: AccountType; netValue: number | null };
export type ProviderPosition = { symbol: string; description: string | null; kind: PositionKind; units: number; price: number | null; multiplier: number; costBasisPerUnit: number | null; currency: string; underlyingSymbol?: string; optionType?: "call" | "put"; strike?: number; expirationDate?: string; raw: unknown };
export type ProviderBalance = { cash: number; currency: string };
export type ProviderTransaction = { externalId: string; date: string; type: string; description: string | null; amount: number | null; units: number | null; price: number | null; symbol: string | null; raw: unknown };
export type ValuePoint = { date: string; totalValue: number };
export interface PortfolioProvider {
  listAccounts(): Promise<ProviderAccount[]>;
  getPositions(externalAccountId: string): Promise<ProviderPosition[]>;
  getBalances(externalAccountId: string): Promise<ProviderBalance[]>;
  getTransactions(externalAccountId: string, startDate: string): Promise<ProviderTransaction[]>; // follows pagination
  getValueHistory(externalAccountId: string): Promise<ValuePoint[] | null>; // null when the add-on is disabled
  getConnectUrl(opts: { reconnectConnectionId?: string; returnUrl: string }): Promise<string>;
  check(): Promise<void>; // throws on bad credentials
}
```

- `normalize.ts`: `toAccountType(rawType: string): AccountType` ("IRA"/"IRRL"/"SEP"→`ira`, "ROTH"→`roth`, contains "HSA"→`hsa`, "investmentAccount"/"INDIVIDUAL"/"JOINT"/margin/cash→`brokerage`, else `other`). Also `toPosition(p): ProviderPosition` (kind map: `stock|adr|preferred_stock`→`stock`, `etf`, `mutualfund`→`mutual_fund`, `bond`, `option`, `future`, anything with `cash_equivalent: true`→`cash_equivalent`, else `other`; multiplier from `instrument.multiplier`, default 1). And `toTransaction(t)`.
- `client.ts`: `createSnapTradeProvider(creds: { clientId: string; consumerKey: string }): PortfolioProvider` (server-only).

- [ ] **Step 1: Write failing tests** on the fixtures. `toPosition(optionFixture)` gives `{ kind: "option", multiplier: 100, optionType: "call", strike: 700, expirationDate: "2026-12-18", underlyingSymbol: "QQQ" }`. A money-market fixture with `cash_equivalent: true` gives `kind: "cash_equivalent"`. Short `units: "-2"` gives `-2`. `toAccountType("IRRL") === "ira"` and `toAccountType("investmentAccount") === "brokerage"`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement the normalizers**, then `createSnapTradeProvider`. It uses `listAllUserAccounts`, `getAllAccountPositions`, `getUserAccountBalance`, `getAccountTransactions` (loop `offset` by 1000 until `offset >= pagination.total`), `getAccountBalanceHistory` (return `null` on a 4xx "not enabled" error), `loginSnapTradeUser({ connectionType: "read", customRedirect: returnUrl, immediateRedirect: true, reconnect })` and `apiStatus.check()` plus `listAllUserAccounts` for `check()`. `netValue` is read from `account.net_value.amount`.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: SnapTrade provider with normalization`.

### Task 5: Cash-flow classifier

**Files:** Create `src/lib/flows/classify.ts`, `src/lib/flows/classify.test.ts`

**Interfaces:**
- Consumes: `ProviderTransaction`.
- Produces: `classifyTransaction(t: ProviderTransaction, priceLookup: (symbol: string, date: string) => number | null): ClassifiedFlow | null`, where `ClassifiedFlow = { kind: FlowKind; amount: number | null; status: FlowStatus; isFuturesSweep: boolean }`. `null` means "not a flow". Implements the table in spec §6.3.

- [ ] **Step 1: Write failing tests**, one per row of the §6.3 table:
  - `CONTRIBUTION` amount 5000, description "ACH DEPOSIT" → `{ kind: "deposit", amount: 5000, status: "auto" }`.
  - `CONTRIBUTION` with description "FUBOTV INC" (looks like a security) → `status: "needs_review"`.
  - `WITHDRAWAL` −2000 → `{ kind: "withdrawal", amount: -2000, status: "auto" }`.
  - `JRNLSEC` with units 10, amount 0, price null, lookup returning 150 → `{ kind: "securities_in", amount: 1500 }`. Same with the lookup returning null → `{ amount: null, status: "needs_review" }`.
  - `SWEEP_IN` "Sweep from Futures" amount 3000 → `{ kind: "internal", amount: 3000, isFuturesSweep: true }`.
  - `SWEEP_OUT` "Sweep to bank" → `null`.
  - `BUY`, `SELL_TO_CLOSE`, `DIVIDEND`, `REI`, `INTEREST`, `FEE`, `SPLIT`, `OPTIONEXPIRATION` → `null`.
  - Unknown type with amount ≠ 0 and no symbol → `needs_review`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** "Looks like a security": the description has no word from `["ACH","WIRE","DEPOSIT","TRANSFER","CONTRIB","FUNDS","CHECK","ELECTRONIC"]` (case-insensitive).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: cash-flow classifier`.

### Task 6: Sync service, backfill, nightly cron

**Files:**
- Create: `src/lib/sync/store.ts` (interface + Supabase implementation), `src/lib/sync/sync.ts`, `src/lib/sync/sync.test.ts`, `src/lib/sync/fake-store.ts` (in-memory, test only)
- Create: `src/lib/supabase/admin.ts` (service-role client factory, server-only)
- Create: `src/app/api/cron/sync/route.ts`, `vercel.json` (`{"crons":[{"path":"/api/cron/sync","schedule":"30 10 * * *"}]}`)
- Create: `src/lib/dates.ts` (`marketDate(now: Date): string`, the America/New_York date of the last completed trading session, weekends rolled back to Friday)

**Interfaces:**
- Consumes: `PortfolioProvider`, `classifyTransaction`, `decryptSecret`.
- Produces:
  - `interface SyncStore { upsertAccount(...); upsertSnapshot(s: SnapshotInput): Promise<void>; replacePositions(accountId: string, rows: PositionInput[]): Promise<void>; upsertFlows(rows: FlowInput[]): Promise<void>; hasSyncSnapshot(accountId: string): Promise<boolean>; lastSyncedAt(connectionId: string): Promise<string | null>; setConnectionStatus(id: string, status: ConnectionStatus, error?: string): Promise<void>; recordRun(run: SyncRunInput): Promise<void>; }`. Input types mirror the §6.1 columns.
  - `syncConnection(args: { store: SyncStore; provider: PortfolioProvider; connection: { id: string; userId: string }; now: Date; backfill: boolean }): Promise<SyncResult>`.
  - `syncAll(args: { store: SyncStore; providerFor: (conn) => PortfolioProvider; connections: ...; now: Date }): Promise<SyncResult[]>`, which catches per connection.
  - Route: `GET /api/cron/sync` requires `Authorization: Bearer ${CRON_SECRET}` (401 otherwise, 503 if env is missing). It syncs all active connections, then calls `fetchMarketData` (Task 11; until then a no-op stub exported from `src/lib/market/fetch.ts`).

Rules to implement (spec §6.2–6.4):
- Snapshot: `total_value = netValue`, `cash_value = Σ balances.cash`, `source = "sync"`, `as_of_date = marketDate(now)`. If `|netValue − (cash + Σ non-cash_equivalent market values)| / netValue > 0.02`, add a note to the run's `error` field without failing.
- Positions: `market_value = units × price × multiplier`, `cost_basis_total = units × costBasisPerUnit × multiplier`.
- Transactions are fetched from `lastSyncedAt − 7 days`, or from the first value-history date on backfill. Each flow is upserted with `external_txn_id`.
- Backfill: write value history as `source = "backfill", is_estimated = true`, skipping dates that already have a `sync` row. The first `sync` snapshot for an account that has backfill rows and no earlier sync row gets `is_rebaseline = true`.
- Mirrored sweeps: for each flow with `isFuturesSweep`, if a manual account exists with `linked_account_id` = this account, also upsert the opposite-signed `internal` flow on it, with `external_txn_id = "mirror:" + original`.

- [ ] **Step 1: Write failing tests** with `FakeStore` and a fake provider:
  - `snapshot uses net value and excludes cash equivalents from the sanity sum`.
  - `option market value applies multiplier` (5 contracts × 2.3631 × 100 = 1181.55).
  - `resync is idempotent`: run twice with the same data, and the store has 1 snapshot, the same positions, and no duplicate flows.
  - `backfill never overwrites a sync row`, and `first sync after backfill is a rebaseline`.
  - `futures sweep is mirrored onto linked manual account`.
  - `one failing connection does not stop others`: provider A throws, so A gets status `error` with the message and no snapshot, while B is synced.
  - `marketDate`: Sunday 2026-11-29 10:30 UTC → `"2026-11-27"`, and Tuesday 2026-12-01 10:30 UTC → `"2026-11-30"`.
- [ ] **Step 2: Run `npx vitest run src/lib/sync src/lib/dates`.** Expected: FAIL.
- [ ] **Step 3: Implement** `sync.ts`, `fake-store.ts`, `dates.ts`, then the Supabase `SyncStore` (service-role client) and the route.
- [ ] **Step 4: Run.** Expected: PASS. Then `npx tsc --noEmit && npm run build`.
- [ ] **Step 5: Commit** `feat: SnapTrade sync, backfill and nightly cron`.

### Task 7: Settings → Connections

**Files:**
- Create: `src/app/(app)/settings/page.tsx`, `src/app/(app)/settings/actions.ts`, `src/components/settings/connection-form.tsx`, `src/components/settings/accounts-list.tsx`
- Create: `src/lib/sync/run-for-user.ts` (`syncUserConnection(connectionId: string, opts: { backfill: boolean }): Promise<SyncResult>`, server-only, which checks that the connection belongs to the current user first)

**Interfaces:**
- Consumes: `createSnapTradeProvider`, `encryptSecret`/`decryptSecret`, `syncConnection`, `provider_connections_public`.
- Produces server actions: `saveSnapTradeKey(form: FormData)`, `linkBrokerage(connectionId: string, reconnect?: string)` (redirects to the portal), `syncNow(connectionId: string)`, `disconnect(connectionId: string)` (deletes the connection row and keeps accounts and snapshots, setting `accounts.connection_id` null), `updateAccount(accountId: string, patch: { group_name?: string | null; include_in_totals?: boolean; display_name?: string })`.

- [ ] **Step 1:** `saveSnapTradeKey` validates with `provider.check()`. On failure, it returns `{ error }` without storing anything. On success, it inserts the encrypted key and returns `{ ok: true }`. Only server code ever sees the plaintext.
- [ ] **Step 2:** `linkBrokerage` uses `returnUrl = ${origin}/settings?linked=1`. When the page loads with `linked=1`, it calls `syncUserConnection(id, { backfill: true })` and shows the result.
- [ ] **Step 3:** The page shows the connection status and last synced time, an error banner with a Reconnect button when `status = "error"`, and the accounts list with group (free text, suggested "Safe"/"Risky") and an include toggle. If backfill returned no history, it shows the §6.4 message about the free add-on.
- [ ] **Step 4: Verify** `npm run lint && npx tsc --noEmit && npm run build`. Then manually with Joe's key: save the key, link Schwab, and confirm 4 accounts appear and `account_snapshots` has backfill rows from 2025-11-29.
- [ ] **Step 5: Commit** `feat: connections settings`.

### Task 8: Holdings page

**Files:** Create `src/lib/holdings/rows.ts`, `src/lib/holdings/rows.test.ts`, `src/components/holdings/holdings-table.tsx`. Modify `src/app/(app)/holdings/page.tsx`.

**Interfaces:**
- Produces: `buildHoldingRows(positions: Tables<"positions">[], accounts: Pick<Tables<"accounts">, "id" | "display_name" | "include_in_totals" | "archived_at">[], totalValue: number, today: string): HoldingRow[]`, where `HoldingRow = { accountName; symbol; description; kind; units; price; marketValue; costBasis; unrealized: number | null; unrealizedPct: number | null; weight: number; option?: { underlying; type; strike; expiration; dte: number } }`. Excludes `cash_equivalent` rows. `weight = marketValue / totalValue`, where `totalValue` is the sum of included accounts' latest `total_value`.

- [ ] **Step 1: Write failing tests:** a long call with cost 1.8651, price 2.3631, 5 contracts gives unrealized ≈ 249.00 and pct ≈ 0.2670. A short put (units −3, cost 2.9851, price 3.795) gives unrealized ≈ −243.00. `dte` for expiration 2026-12-18 on 2026-11-29 is 19. Null cost basis gives `unrealized: null`. Archived or excluded accounts are omitted.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, then the table: columns per §6.10, a grouped/flattened toggle, `text-gain`/`text-loss`, and `tabular-nums`.
- [ ] **Step 4: Run tests, then build.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: holdings from synced positions`.

### Task 9: Cash-flow review page

**Files:** Create `src/app/(app)/cash-flows/page.tsx`, `src/app/(app)/cash-flows/actions.ts`, `src/components/cash-flows/flow-row.tsx`

**Interfaces:**
- Produces server actions: `confirmFlow(id: string)`, `ignoreFlow(id: string)`, `editFlow(id: string, patch: { amount: number; flow_date: string; kind: FlowKind })` (which sets `status = "confirmed"`), and `addFlow(accountId: string, input: { amount: number; flow_date: string; kind: FlowKind; description?: string })` (status `confirmed`, `external_txn_id = "manual:" + uuid`).
- Produces: `countFlowsNeedingReview(userId)` for the dashboard badge. It counts `needs_review` rows.

- [ ] **Step 1:** The page lists `needs_review` first, then `auto` rows from the last 90 days, with account, date, description, kind and amount. A null amount shows "Needs a value" in `text-loss`.
- [ ] **Step 2:** Wire the actions, revalidating `/cash-flows` and `/dashboard`.
- [ ] **Step 3: Verify** with lint, tsc and build. Manually: confirm, ignore and edit one row each.
- [ ] **Step 4: Commit** `feat: cash-flow review`.

### Task 10: Return engine

**Files:** Create `src/lib/performance/returns.ts`, `src/lib/performance/returns.test.ts`, `src/lib/performance/series.ts`, `src/lib/performance/series.test.ts`

**Interfaces:**
- Produces:
  - `buildDailySeries(input: { accounts: { id: string; source: AccountSource; includeInTotals: boolean }[]; snapshots: { accountId: string; date: string; totalValue: number; isEstimated: boolean; isRebaseline: boolean }[]; flows: { accountId: string; date: string; amount: number | null; kind: FlowKind; status: FlowStatus; pairKey?: string }[]; start: string; end: string }): DailyPoint[]`, where `DailyPoint = { date: string; value: number; flow: number; skip: boolean; estimated: boolean; incomplete: boolean }`. Dates are calendar days from `start` to `end`. Only days where at least one included synced account has a snapshot are kept (trading days).
  - `dailyReturn(prevValue: number, value: number, flow: number): number | null`: `(V − Vprev − F) / (Vprev + 0.5F)`; `null` if the denominator is ≤ 0.
  - `linkReturns(points: DailyPoint[]): { twr: number; dollarGain: number; estimated: boolean; incomplete: boolean }`: chain-links non-skip days. `dollarGain = V_end − V_start − ΣF` (excluding the start day's flow).
  - `annualize(totalReturn: number, days: number): number`.
- Rules (spec §6.6–6.7): synced accounts carry the last value forward, and flows on non-snapshot days roll to the next snapshot day. Manual accounts carry forward the last entered value plus counted flows since then. Counted flows have status `auto`, `confirmed` or `needs_review`; `ignored` is excluded. `internal` flows are dropped at portfolio level only when both sides (same `pairKey`, i.e. `external_txn_id` and its `mirror:` twin) belong to included accounts. A day with a snapshot `isRebaseline` is `skip`. A null-amount flow marks every point from that day on as `incomplete`. A point is `estimated` if any contributing snapshot is estimated, or a manual value is older than 7 days.

- [ ] **Step 1: Write failing tests:**
  - `dailyReturn(100, 110, 0) === 0.1`; `dailyReturn(100, 160, 50)` ≈ `10/125 = 0.08`.
  - `skips non-positive denominator`: `dailyReturn(0, 5000, 5000)` is null.
  - `linkReturns` over 100 → 110 → 99 gives twr ≈ −0.01.
  - Deposit of 50 on a weekend rolls to Monday's point.
  - `rebaseline day contributes no return`: 100 → (rebaseline) 103 → 103 gives twr 0.
  - `paired internal flows cancel`: brokerage −3000 sweep plus futures +3000 mirror, both included, gives portfolio flow 0.
  - `unpaired internal flow counts as external`: futures account excluded, so the brokerage flow is −3000.
  - `manual account carries value plus flows`: futures 10,000 on day 1, +3000 mirror on day 3, no new value, so day 3 value is 13,000 and the portfolio return is unaffected.
  - `null-amount flow marks incomplete`.
  - `annualize(0.21, 730)` ≈ 0.1.
- [ ] **Step 2: Run `npx vitest run src/lib/performance`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: time-weighted return engine`.

### Task 11: Benchmarks and risk-free data

**Files:** Create `src/lib/market/tiingo.ts`, `src/lib/market/fred.ts`, `src/lib/market/fetch.ts` (replaces the Task 6 stub), `src/lib/market/benchmarks.ts`, `src/lib/market/benchmarks.test.ts`, `scripts/backfill-market-data.ts` (run once with `npx tsx`)

**Interfaces:**
- Produces:
  - `BENCHMARKS = [{ id: "SPY" }, { id: "QQQ" }, { id: "AGG" }, { id: "60/40", blend: { SPY: 0.6, AGG: 0.4 } }] as const`.
  - `fetchMarketData(admin: SupabaseClient, now: Date): Promise<void>`: upserts Tiingo `adjClose` for SPY, QQQ and AGG from the latest stored date (or 2024-12-01) to today into `benchmark_prices`, and FRED `DTB3` observations into `risk_free_rates` (`annual_rate = value / 100`; skip "." values).
  - `benchmarkReturn(prices: { date: string; close: number }[] | Record<string, { date: string; close: number }[]>, start: string, end: string, blend?: Record<string, number>): number`: chain-linked daily returns; for a blend, the weighted sum of constituent daily returns each day (daily rebalance).

- [ ] **Step 1: Write failing tests:** a single series 100 → 105 → 110.25 gives 0.1025. A 60/40 blend where SPY gives +10% and AGG gives 0% in one day gives 0.06. A start date with no price uses the last close on or before it.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `benchmarkReturn`, then the fetchers (plain `fetch`, keys from env, server-only) and the backfill script.
- [ ] **Step 4: Run tests, then build.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: benchmark and risk-free market data`.

### Task 12: Dashboard

**Files:** Create `src/lib/allocation/buckets.ts`, `src/lib/allocation/buckets.test.ts`, `src/lib/dashboard/load.ts`, `src/components/dashboard/*` (summary cards, returns table, value chart, allocation, banners). Modify `src/app/(app)/dashboard/page.tsx`. Add the shadcn `chart` component (`npx shadcn@latest add chart`, run on Joe's Mac if the registry is blocked; see project memory).

**Interfaces:**
- Consumes: `buildDailySeries`, `linkReturns`, `benchmarkReturn`, `BENCHMARKS`, `countFlowsNeedingReview`.
- Produces: `bucketFor(p: { kind: PositionKind; description: string | null }): Bucket`, where `Bucket = "cash" | "equities" | "bonds" | "options" | "futures" | "other"`. Bond if kind `bond`, or if a fund's description matches `/\b(bond|treasury|aggregate|income|fixed)\b/i`; `stock`/`etf`/`mutual_fund` → equities. Also `allocate(positions, cashByAccount, totalValue): { bucket: Bucket; value: number; pct: number }[]`, where cash = Σ account cash (cash equivalents are already inside it).

- [ ] **Step 1: Write failing tests:** `bucketFor({ kind: "etf", description: "ISHARES CORE US AGGREGATE BOND" }) === "bonds"`, and `bucketFor({ kind: "etf", description: "VANGUARD TOTAL STOCK" }) === "equities"`. `negative options bucket`: positions 9,000 equities, −400 options, cash 1,400, total 10,000 gives options pct −0.04 and pct values summing to 1.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, then the page. The group filter (`?group=`) uses All plus each distinct `group_name`. Cards: total value and change since the previous point. A returns table with YTD (start = the last snapshot on or before Dec 31 of the prior year) and since-start, one column each for the portfolio and each benchmark. A value chart (YTD / 1Y / All). Allocation. Banners for connection errors, "N flows need review", "includes estimated data" and "1 transfer needs a value" (hide the return figures when `incomplete`).
- [ ] **Step 4: Run tests, then lint, tsc and build.** Expected: PASS. Manually confirm YTD appears for Joe's accounts with the "includes estimated data" note.
- [ ] **Step 5: Commit** `feat: dashboard with returns vs benchmarks`.

### Task 13: Manual accounts (Schwab futures)

**Files:** Create `src/app/(app)/settings/manual-actions.ts`, `src/components/settings/manual-account-form.tsx`, `src/components/settings/update-value-form.tsx`, `src/components/settings/manual-positions-editor.tsx`. Modify `src/app/(app)/settings/page.tsx`.

**Interfaces:**
- Consumes: `accounts.linked_account_id`, and the mirrored flows from Task 6.
- Produces server actions: `createManualAccount(input: { display_name: string; account_type: AccountType; group_name?: string; linked_account_id?: string })`. Also `recordManualValue(accountId: string, input: { as_of_date: string; total_value: number; cash_value?: number })`, which upserts an `account_snapshots` row with `source = "manual"`. And `replaceManualPositions(accountId: string, rows: PositionInput[])`, where market value is computed as in Task 6. Each action rejects a non-manual account.

- [ ] **Step 1:** Creating a futures account with "Mirror sweeps from" set to the Schwab brokerage account sets `linked_account_id`. The next sync mirrors existing sweep flows. On creation, mirror flows already stored for the linked account by calling the same mirror helper exported from `sync.ts`.
- [ ] **Step 2:** The update-value form defaults the date to `marketDate(new Date())`.
- [ ] **Step 3: Verify** with lint, tsc and build. Manually: create the futures account, enter a value, and confirm the dashboard total includes it and sweeps no longer move the portfolio return.
- [ ] **Step 4: Commit** `feat: manual accounts with mirrored futures sweeps`.

---

**Later (not in this plan; spec §2):** thinkorswim CSV import, Sharpe and Sortino ratios (data captured in Tasks 10–11), annualized multi-year view, delta exposure, commercial SnapTrade key.
