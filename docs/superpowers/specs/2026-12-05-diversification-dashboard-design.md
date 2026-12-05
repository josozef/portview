# Diversification dashboard

Date: 2026-12-05 · Status: approved by Joe 2026-12-05

## Intent

Joe wants the dashboard to answer one question first: **how diversified or
concentrated is my portfolio?** His design (Claude Design artifact
"PortSniper Performance Dashboard", sample data) also covers performance and
risk against benchmarks. Allocation has to go beyond stocks/bonds/cash to
the asset classes he actually holds: precious metals, industrial metals,
energy, softs, and currencies including crypto.

Users: Joe, maybe one friend. Possibly 1,000 paying users one day, so data
sources and schema must not paint us into a corner, but nothing is built for
that scale now.

## Goals

1. Classify every position by **what it moves with**, not by how it is held:
   a gold future, a GLD call and GLD shares all count as precious metals.
2. Show allocation across the new asset classes, plus long vs short exposure.
3. Look inside equity and bond funds for sectors (vs the S&P 500), regions,
   style box, and a new **top exposures** list (largest single names after
   look-through), so overlapping funds show real concentration.
4. Performance and risk vs benchmarks: period switch, benchmark picker, risk
   table (Sharpe, Sortino, volatility, max drawdown, beta, alpha) and a
   risk/return chart.

## Non-goals

- Notional or delta-adjusted sizing. **Exposure is market value** (Joe,
  2026-12-05: his own risk management covers notional). Sizing lives in one
  function so notional can be added later.
- Option greeks, intraday data, trade history.
- Futures positions (not in SnapTrade; the manual futures account is
  value-only). The futures root map is seeded anyway for the later
  thinkorswim CSV import.
- Customer-facing data licensing. Personal EODHD plan now.

## Anti-goals

- **False precision.** A chart that looks complete while part of the
  portfolio is unclassified or a fund's data is missing. Unclassified value is
  always shown as its own block with its share, and look-through data shows
  its as-of date.
- Treating a commodity or crypto fund's T-bill collateral as "bonds/cash".
- Empty 3Y/5Y charts.

## Constraints

- Project conventions in `CLAUDE.md`: numeric money, derived figures in TS,
  RLS on every table, shared market tables written by the service role only
  and readable by authenticated users (like `benchmark_prices`), app renders
  without env vars.
- Data we have: current positions (symbol, kind, units, price, multiplier,
  market value, `underlying_symbol` and `option_type` for options), daily
  account snapshots (history from Dec 2025, the early part SnapTrade
  estimates), cash flows, SPY/QQQ/AGG adjusted closes and the 3-month T-bill
  rate from 2024-12-01.
- Network: EODHD is reached only from Vercel (and Joe's machine), not from the
  agent sandboxes. Key: `EODHD_API_KEY`, server-only.
- Joe tests every release locally before a PR is opened.

## Approaches considered

1. **One big release.** Simplest to reason about; nothing to see for a long
   time and hard to test well.
2. **Three releases, exposure first (chosen by Joe).** Asset classes (free,
   answers the main question) → fund look-through (EODHD) → performance and
   risk.
3. **Three releases, performance first.** Quickest visible change, but defers
   the reason for the page.

Data source for look-through (Joe chose the first):

- **EODHD Fundamentals, personal plan ($59.99/mo)** behind a provider module.
  ETF holdings with sector, country and weight per holding; sector and region
  weights per fund; stock fundamentals (sector, country, market cap).
- **SEC N-PORT filings.** Free, no license limits, but holdings are 2–5 months
  old, no sectors (SIC codes only), no value/growth. The swap target if the
  app opens to customers.
- FMP: fund holdings only on its $139/mo plan; display rights quote-only.

## Design

### Taxonomy (all releases)

| Asset class | Sub-classes |
|---|---|
| Equities | (sectors and regions come from release 2) |
| Bonds | — |
| Commodities | Precious metals, Industrial metals, Energy, Softs & agriculture, Broad commodities |
| Currencies | Fiat, Crypto |
| Cash | — |
| Other / Unclassified | — |

Tags sit on top of the class, e.g. `commodity-linked` on miners. Decided with
Joe: **COPX and REMX are Equities (Materials) tagged commodity-linked**, not
industrial metals. The dashboard can show "commodity-linked equities" as an
optional overlay line under Commodities.

Grains and livestock fold into "Softs & agriculture" (my call: Joe named
softs; a separate grains class isn't worth it yet). Multi-commodity funds
(FTGC) go to "Broad commodities" (my call; splitting by the fund's published
weights is a later option).

### Release 1: asset classes

**Schema** (new migration):

- `instrument_classes` (shared, service-role written, authenticated read):
  `symbol` PK, `asset_class`, `sub_class` null, `direction` smallint
  (+1, or −1 for inverse funds), `tags text[]`, `look_through boolean`
  (whether fund holdings data is meaningful, false for trusts and
  futures-based funds), `note`. Seeded in the migration with common
  commodity, currency, crypto, inverse and bond ETFs, Joe's 15 ETFs, and
  futures roots (GC, SI, HG, PL, CL, NG, RB, HO, ZC, ZS, ZW, KC, SB, CC, CT,
  LE, HE, ES, NQ, RTY, YM, ZN, ZB, ZF, ZT, 6E, 6J, 6B, 6A, 6C, DX, BTC, ETH).
- `user_instrument_classes`: same columns plus `user_id`, PK
  `(user_id, symbol)`, RLS on `auth.uid()`. A user's row wins over the shared
  one, so an unknown ticker can be classified without a deploy. Kept in the
  database (not a TS constant) for that reason (my call).

Joe's ETFs, seeded:

| Symbol | Class | Notes |
|---|---|---|
| SPY, QQQ, MCHI, INDA, TAN | Equities | look-through |
| COPX, REMX | Equities | tag commodity-linked, look-through |
| HEFT | Other (multi-asset) | Hedgeye Fourth Turning, fund of funds with shorts; no look-through |
| STOT | Bonds | look-through |
| TBF | Bonds, direction −1 | inverse 20+yr Treasury; no look-through |
| GLD, SLV | Commodities / Precious metals | trusts, no look-through |
| FTGC | Commodities / Broad | futures + T-bills, no look-through |
| IBIT, BITO | Currencies / Crypto | no look-through |

**Classification** (`src/lib/allocation/classify.ts`, pure, unit-tested;
replaces `bucketFor`):

1. Key symbol: options use `underlying_symbol`; futures use the root of the
   symbol; everything else its own symbol.
2. Look up user row, then shared row.
3. No row: fall back by kind (stock → Equities; ETF/mutual fund → Bonds if
   the description matches the existing bond regex, else Equities;
   bond → Bonds; cash_equivalent → Cash) and mark the position
   `autoClassified` so the UI can list it. Anything else → Unclassified.

**Sizing** (`exposure(position, class)`, the one swappable function):
`market_value × direction × optionSign`, where `optionSign` is −1 for puts
and +1 otherwise. So a long SPY put counts as negative equity exposure and a
short put as positive, which matches what the position bets on. Cash is
account cash (which already includes money-market positions, as today).

**Manual accounts.** They count by their entered value, as today; their
positions stay reference-only (futures positions carry notional, not value).
The **futures account counts as Cash**: under market-value sizing a future's
value is about zero and the account's net liq is collateral. The long/short
panel notes "futures exposure not included (market value)". Other manual
accounts count as Unclassified until given an asset class: a nullable
`accounts.asset_class` (and `sub_class`), set in the manual account form,
overrides both defaults (futures as Cash agreed with Joe; the override is
my call).

**Percent base.** Every percentage in release 1 is a share of **total value**
(the included accounts' net liq, cash included), so Long can exceed 100% and
Short is negative. "Cash excluded" in the long/short panel means cash is not
counted as long exposure; the base stays total value. Unclassified's share is
also of total value (my call).

**Dashboard UI** (replaces today's Allocation card):

- **Asset allocation treemap**: long exposure by sub-class (class colour
  family, sub-class shades), % of total value and dollars in each tile;
  clicking a class tile drills into its positions (builder's call: a tooltip
  list or an inline table). Short exposure can't sit in a treemap, so a
  **Short** strip under it lists negative exposure by class.
- **Long / short panel**: Long, Short, Net, Gross as % of total value, cash
  excluded, labelled "market value" (not "delta-adjusted").
- **Unclassified / auto-classified** note when any value fell back, linking
  to a small "Classify symbols" section in Settings: held symbols with no
  row, each with an asset-class / sub-class select writing to
  `user_instrument_classes`.
- Portfolio tabs (All / Safe / Risky) keep working: every figure is computed
  from the selected accounts.

### Release 2: look inside funds

**Coverage check (2026-12-05, Joe's key, `fundamentals/{SYM}.US`, 10 requests
per call):** equity ETFs (SPY, QQQ, MCHI, INDA, TAN, REMX, COPX) return full
holdings (Code, Exchange, Name, Sector, Industry, Country, Region, Assets_%),
Sector_Weights, World_Regions and Market_Capitalisation buckets (Mega, Big,
Medium, Small, Micro). GLD, SLV, IBIT, BITO, FTGC, STOT and TBF return one
placeholder holding and empty weights, so the symbol map handles them, as
designed. HEFT is a fund of funds (top holdings are Treasury, money market,
managed-futures and commodity ETFs) with 28 negative-weight shorts: its row
becomes **Other / multi-asset, no look-through**. Valuations_Growth is null
for every fund and there are no style fields, so the **style box is size
only**. Holdings have no as-of date; show `General.UpdatedAt` as "refreshed".
A fund that returns ≤ 1 holding and all-zero sector weights counts as no
usable look-through. Go: coverage is above the 80% bar.

**Sector names follow EODHD's (Morningstar-style) list**, not GICS: Basic
Materials, Consumer Cyclicals, Financial Services, Real Estate, Communication
Services, Energy, Industrials, Technology, Consumer Defensive, Healthcare,
Utilities. Stocks held directly use `General.Sector`, which uses the same
names. This replaces "11 GICS names" below.

- `src/lib/market/eodhd.ts`: provider module behind an interface
  (`getFundExposure(symbol)`, `getSecurityProfile(symbol)`) so SEC N-PORT can
  replace it. First task: a coverage script run on Joe's machine for his 15
  ETFs before subscribing for good.
- Tables (shared, service-role written): `fund_exposures` (symbol, as_of,
  sector_weights, region_weights, holdings jsonb with symbol, name, sector,
  country, weight; fetched_at) and `security_profiles` (symbol, sector,
  industry, country, region, market_cap, fetched_at).
- Refresh in the nightly cron (`/api/cron/sync`) after market data: held
  symbols with `look_through` true whose data is over 7 days old, capped per
  run like the Tiingo dividend refresh. Stocks held directly get a profile.
- Sectors normalised to the 11 GICS names plus Unclassified. **S&P 500
  weights come from SPY's own look-through**, so there's no second source.
- Equity views, all over equity exposure (direct stocks + equity funds ×
  holding weights): **sector treemap with ± points vs S&P**, **regional
  exposure**, **style box** (size from market cap: large ≥ $10B, mid
  $2–10B, small < $2B; value/blend/growth only if EODHD provides it,
  otherwise the box shows size only), **top exposures** (top 10 names with
  % of total value and which funds they come from).
- Funds with no data count as Unclassified in these views, with the as-of
  date and coverage shown.
- **Non-equity holdings inside a fund** (bonds, cash, other funds, commodity
  ETFs) are left out of the equity views; their share of the fund shows as
  "Non-equity holdings" in the coverage note. No nested look-through. A
  fund's own class is set by its row in `instrument_classes`; if HEFT turns
  out to be mostly non-equity, its row becomes Other / multi-asset (my call).
- STOT's `look_through` is **false** for now: there are no bond views yet.
- **Go/no-go after the coverage check** (my call): ship release 2 if EODHD
  covers at least 80% of equity-fund value; otherwise stop and bring Joe the
  gaps and the SEC N-PORT option before building further.

### Release 3: performance and risk

Page order follows Joe's design: header (period switch, benchmark picker,
portfolio tabs), return hero, value chart, risk table and chart, then the
exposure views (allocation and long/short, style box, sectors, regions, plus
top exposures). Release 1 and 2 cards slot into the bottom half of today's
page in that order. The design is readable with the artifact tools (slug
`5560a6de-249d-4670-a1e1-59bcd5b22fab`, file `project/Main.dc.html`).

The period switch **replaces** today's chart range control (YTD / 1Y / All)
and drives the hero, chart, and risk views; it replaces the YTD stat card
and the "Returns vs benchmarks" table. The `range` URL param keeps its name
with values `ytd`, `1y`, `all`, `3y`, `5y`. Exposure views always use current
positions and ignore the period.

- **Period switch: YTD / 1Y / Since start.** 3Y and 5Y appear automatically
  once the series covers that span (Joe agreed).
- **Benchmark picker**: the existing list (SPY, QQQ, AGG, 60/40).
- Hero: period time-weighted return and dollar gain, with benchmark bars.
- Value chart vs the selected benchmark rebased to the same starting value.
- **Risk table** for portfolio and each benchmark, from daily returns over the
  period: annualised return, volatility (daily SD × √252), Sharpe
  (excess over the average T-bill rate for the period ÷ volatility), Sortino
  (downside deviation below the risk-free rate), max drawdown, and beta and
  alpha (Jensen's) vs SPY only. Rebaseline days are excluded as today; a
  period that includes estimated history is labelled.
- **Risk/return chart** (as in the design): choose Sharpe, Sortino or
  volatility by clicking its row in the risk table. Always a scatter of
  annualised return (y) against risk (x), one point for the portfolio and
  one per benchmark, with the risk-free rate as a horizontal line. x is
  volatility for Sharpe and Standard deviation, downside deviation for
  Sortino. Beta and alpha are not charted.
- New math in `src/lib/performance/risk.ts`, unit-tested against hand-checked
  fixtures.

## Left to the builder

- Component structure, chart implementation (existing charts are hand-rolled
  SVG; keep that or use what `value-chart.tsx` uses), colours within the
  existing `--chart-*` tokens, drill-down interaction, empty and loading
  states, seed list beyond the symbols named here, exact cron cap.
- Demo data and marketing screenshots: update `src/lib/demo/data.ts` only if
  the dashboard screenshot breaks; never real data.
