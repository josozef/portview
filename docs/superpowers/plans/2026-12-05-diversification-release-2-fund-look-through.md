# Diversification dashboard, release 2 (look inside funds) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fetch fund holdings and stock profiles from EODHD nightly and show equity sectors (vs the S&P 500), regions, a size-only style box and top exposures on the dashboard.

**Architecture:** A provider module parses EODHD fundamentals into two shared tables (`fund_exposures`, `security_profiles`), refreshed in the nightly cron like the Tiingo dividend refresh. A pure `buildLookThrough()` combines the user's equity positions with that data; new cards render it with the logo-green ramp.

**Tech Stack:** Next.js 16, TypeScript, Supabase, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-diversification-dashboard-design.md` (Release 2, incl. coverage-check notes)

## Global Constraints

- EODHD endpoint `https://eodhd.com/api/fundamentals/{CODE}.US?api_token=KEY&fmt=json`; `CODE` = symbol with `.`/`/` → `-`. 10 requests per call. Key `EODHD_API_KEY`, server-only; refresh skipped when unset.
- Refresh: held funds (kind etf/mutual_fund) whose class has `look_through` true or that have no class row, plus `SPY` always; held stocks get a profile. Due when never refreshed or older than 7 days; at most 100 symbols per run; a failure is retried the next night (same stamp rule as dividends).
- A fund is **usable** when it has ≥ 2 holdings or any non-zero sector weight.
- Weights stored as fractions (EODHD `Equity_%`/`Assets_%` ÷ 100).
- Sector names: EODHD's 11 (Basic Materials, Consumer Cyclicals, Financial Services, Real Estate, Communication Services, Energy, Industrials, Technology, Consumer Defensive, Healthcare, Utilities) plus Unclassified.
- Regions shown: North America, Europe, Japan, Asia Pacific ex-Japan, Emerging markets, Other. EODHD → shown: United Kingdom + Europe Developed → Europe; Australasia + Asia Developed → Asia Pacific ex-Japan; Europe Emerging + Asia Emerging + Latin America + Africa/Middle East → Emerging markets.
- Size: Large = Mega + Big (stocks ≥ $10B), Mid = Medium ($2–10B), Small = Small + Micro (< $2B).
- Equity views cover long stock and fund positions classified Equities (options excluded); shares are of that equity total. Data missing for a position → Unclassified in every view.
- Shared tables: RLS on, select for authenticated, written by the service role only.
- Colours: `rampStep` from `src/lib/charts/ramp.ts`; over/underweight text uses `text-gain`/`text-loss`.

## Review Focus

1. EODHD returns 404 / non-JSON / `{}` for a symbol → that symbol is stamped failed, the run continues; test in Task 2.
2. A fund whose sector weights sum to less than 100% → the remainder shows as Unclassified, never dropped; test in Task 3.
3. No equity positions at all → views render an empty state, no NaN; test in Task 3.
4. Holding codes like `AAPL.US` and `BRK-B.US` → shown as `AAPL`, `BRK.B`, and merged with direct holdings of the same stock; test in Task 3.
5. SPY data missing → sector view shows weights without the vs-S&P column; test in Task 3.

---

### Task 1: Schema and types

**Files:** Create `supabase/migrations/20261205120000_fund_look_through.sql`; modify `src/types/database.ts`.

- `fund_exposures(symbol text pk, usable boolean not null default false, sector_weights jsonb not null default '{}', region_weights jsonb not null default '{}', size_weights jsonb not null default '{}', holdings jsonb not null default '[]', holdings_count int, source_updated_at date, refreshed_at timestamptz, last_error text)`.
- `security_profiles(symbol text pk, name text, sector text, industry text, country text, region text, market_cap numeric, refreshed_at timestamptz, last_error text)`.
- Types `FundExposureRow`, `SecurityProfileRow`, `FundHolding = { symbol: string; name: string | null; sector: string | null; region: string | null; weight: number }`.
- [ ] Write, `npx tsc --noEmit` clean, commit.

### Task 2: EODHD provider and nightly refresh

**Files:** Create `src/lib/market/eodhd.ts`, `src/lib/market/eodhd.test.ts`, `src/lib/market/fixtures/eodhd-spy.json` (trimmed, made-up values in the real shape), `src/lib/market/lookthrough-refresh.ts`, `src/lib/market/lookthrough-refresh.test.ts`; modify `src/lib/market/fetch.ts`.

**Interfaces:**
- `eodhdCode(symbol: string): string` ("BRK.B" → "BRK-B.US").
- `fetchEodhdFundamentals(symbol, apiKey): Promise<unknown>` (throws on non-OK).
- `parseFund(raw: unknown): ParsedFund` → `{ usable, sectorWeights: Record<string, number>, regionWeights: Record<ShownRegion, number>, sizeWeights: { large; mid; small }, holdings: FundHolding[], holdingsCount, sourceUpdatedAt: string | null }`.
- `parseStock(raw: unknown): ParsedStock` → `{ name, sector, industry, country, region: ShownRegion | null, marketCap: number | null }`.
- `regionForCountry(iso2: string | null): ShownRegion | null`, `shownRegion(eodhdRegion: string): ShownRegion`.
- `refreshLookThrough(db, apiKey, now, fetcher = fetchEodhdFundamentals): Promise<{ refreshed; failed }>`; reuses `selectStaleSymbols`-style selection with limit 100 and the dividends `refreshStamp` rule.

- [ ] Tests: `eodhdCode`; `parseFund(spy fixture)` → usable, Technology weight as fraction, Europe = UK + Europe Developed, size large = mega + big, holdings symbol `AAPL`; placeholder fund (1 holding, zero sectors) → usable false; `parseStock` maps CountryISO and market cap; `parseFund({})` doesn't throw (usable false). Refresh with a fake db/fetcher: due symbols fetched, a throwing symbol stamped with `last_error`, SPY always included.
- [ ] Run → FAIL; implement; run → PASS; commit.

### Task 3: Look-through computation

**Files:** Create `src/lib/lookthrough/compute.ts`, `src/lib/lookthrough/compute.test.ts`.

**Interfaces:**
- `LookThroughInput = { symbol: string; kind: PositionKind; value: number }` (equity long positions only; caller filters).
- `buildLookThrough(inputs, funds: Map<string, FundExposureLite>, profiles: Map<string, ProfileLite>, benchmark: FundExposureLite | null): LookThrough` →
  `{ equityTotal, coverage: number /* share with data */, sectors: Weighted[], regions: Weighted[], size: { large; mid; small; unclassified }, top: { symbol; name; value; pct; via: string[] }[] /* top 10 */ }`, `Weighted = { key: string; pct: number; value: number; vsBenchmark: number | null }`.
- Stocks: weight 1 to their profile's sector/region/size; no profile → Unclassified. Funds: `value × weight`; unaccounted share → Unclassified. Top exposures: direct stocks plus fund holdings, keyed by display symbol; `via` lists fund symbols (and "direct").
- [ ] Tests for each Review Focus item 2–5 plus: QQQ + direct NVDA merge in top list with `via: ["direct","QQQ"]`; sectors sorted by pct desc with Unclassified last; vsBenchmark = pct − SPY pct.
- [ ] Run → FAIL; implement; run → PASS; commit.

### Task 4: Dashboard data and cards

**Files:** Create `src/lib/data/lookthrough.ts` (`loadLookThroughData(supabase, symbols)`), `src/components/dashboard/sector-exposure.tsx`, `src/components/dashboard/region-exposure.tsx`, `src/components/dashboard/equity-style.tsx`, `src/components/dashboard/top-exposures.tsx`, generalise the treemap tile rendering into `src/components/dashboard/treemap.tsx` (used by allocation, sectors, regions); modify `src/lib/dashboard/load.ts` (`DashboardData.lookThrough`), dashboard page, demo screens + `src/lib/demo/data.ts` (made-up look-through data).
- Cards after Asset allocation: **Equity style** (size column Large/Mid/Small with % of equities, shaded; caption "Share of equity holdings (X% of portfolio). Value/growth data isn't available."), **Sector exposure** (treemap, tile sub-label "+1.2 pts vs S&P"; detail list with all sectors and ± column), **Regional exposure** (treemap), **Top exposures** (table: name, symbol, % of portfolio, via). Each shows "Covers X% of equity holdings · refreshed <date>" when coverage < 100% or data is missing.
- [ ] `npm test`, `tsc`, lint, build clean; render demo screens and look; commit.

### Task 5: Verify and hand over

- [ ] Final whole-branch review; fix Critical/Important; push `feature/fund-look-through`.
- [ ] Hand-over: Joe runs `npx supabase db push --remote`, then fills the tables once by calling the nightly job locally (`curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/sync`), which also runs the usual nightly sync.
