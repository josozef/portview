# Diversification Release 3: Performance, Risk and Page Layout — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the period switch, benchmark picker, return hero, value-vs-benchmark chart, risk table and risk/return chart, and lay the dashboard out in the order of Joe's design.

**Architecture:** Pure math in `src/lib/performance/risk.ts` and `src/lib/dashboard/performance.ts` (period, hero, chart series, risk rows) fed by raw data from `loadDashboard` (points, benchmark prices from the series start, risk-free rates). The page picks period + benchmark from the URL and renders server components, with one client component for the risk table + scatter (shared selected metric).

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind v4, hand-rolled SVG charts, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-diversification-dashboard-design.md` (section "Release 3: performance and risk"). Design: Claude Design artifact `5560a6de-249d-4670-a1e1-59bcd5b22fab`, `project/Main.dc.html`.

## Global Constraints

- Period switch values `ytd`, `1y`, `3y`, `5y`, `all` in the existing `range` URL param (default `ytd`); labels YTD / 1Y / 3Y / 5Y / Since start. 3Y and 5Y appear only once the series starts on or before today − 3 (5) years.
- Benchmark picker: the existing `BENCHMARKS` (SPY, QQQ, AGG, 60/40) in URL param `vs` (default `SPY`).
- The period drives hero, chart and risk views; exposure views ignore it. The YTD stat card and "Returns vs benchmarks" table are removed.
- Volatility = SD of daily returns × √252. Sharpe = excess return ÷ volatility, excess over the average 3-month T-bill rate for the period. Sortino uses downside deviation below the risk-free rate. Max drawdown. Beta and alpha (Jensen's) vs SPY only. Rebaseline (`skip`) days excluded; a period with estimated history is labelled.
- Risk/return chart: click Sharpe, Sortino or Standard deviation in the risk table; scatter of return (y) vs risk (x: volatility, or downside deviation for Sortino), one point per series, risk-free horizontal line. Beta and alpha not charted.
- Colours: logo-green ramp (`--viz-*`); portfolio = `--viz-6`, benchmarks = neutral gray; text in text tokens; `text-gain`/`text-loss` for signed values; `tabular-nums`.
- Demo screens use made-up data only.

## Rulings made while planning (builder's calls the spec leaves open)

- **Annualising short periods.** Sharpe/Sortino/volatility annualise arithmetically (mean daily excess × 252 ÷ SD × √252), so a short YTD doesn't blow up. The "return" row is annualised geometrically only when the period is ≥ 365 days; shorter periods show the plain period return, labelled "Return (period)". Cost if wrong: a label change.
- **Benchmark line in the value chart** gets the same deposits and withdrawals as the portfolio ("what if the money had been in SPY"), not just the same starting value, because deposits would otherwise make the comparison meaningless. Legend: "S&P 500, same deposits and withdrawals". Cost if wrong: one function.
- **Benchmark daily returns are aligned to the portfolio's point dates** (close on or before each date), so beta uses matching days.
- **Minimum data:** risk statistics need ≥ 20 daily returns; otherwise the row shows "—" with "Not enough history for risk figures yet."
- **Total value and today's change** move into the value chart header (the design has no stat cards).
- **Equity style** stays size-only (no value/growth data); **Top exposures** goes full width after Sector/Regional.

## Review Focus

1. Period with fewer than 20 returns, or a single point → no NaN/Infinity anywhere; "—" shown.
2. Zero volatility or zero downside (all returns ≥ rf) → Sharpe/Sortino null, not Infinity.
3. Benchmark prices missing for part of the period (e.g. AGG gap, or prices start after the series) → that series' stats null or computed on what exists, never crash.
4. `range=3y` in the URL before 3 years of history → falls back to YTD.
5. A day with a rebaseline (`skip`) or a null daily return → excluded from returns and drawdown, not treated as 0%.

---

### Task 1: Risk math

**Files:** Create `src/lib/performance/risk.ts`, `src/lib/performance/risk.test.ts`.

**Interfaces — Produces:**
- `type DatedReturn = { date: string; r: number }`
- `portfolioDailyReturns(points: DailyPoint[]): DatedReturn[]` — skips `skip` points and null `dailyReturn`.
- `benchmarkDailyReturns(b: Benchmark, prices: Record<string, PricePoint[]>, dates: string[]): DatedReturn[]` — return between consecutive `dates` from the close on or before each; blends weight constituent interval returns; intervals without both closes are omitted.
- `dailyRiskFree(rates: { date: string; annualRate: number }[], dates: string[]): number[]` — rate on or before each date ÷ 252 (0 if none).
- `type RiskStats = { totalReturn: number; periodReturn: number; annualised: boolean; volatility: number | null; downsideDeviation: number | null; sharpe: number | null; sortino: number | null; maxDrawdown: number | null; beta: number | null; alpha: number | null }`
- `riskStats(returns: DatedReturn[], rfDaily: Map<string, number>, days: number, spy?: DatedReturn[]): RiskStats` — `periodReturn` geometric-annualised when `days ≥ 365` (`annualised: true`), else total.
- `MIN_RETURNS = 20`

- [ ] Tests (hand-checked fixtures): SD×√252 on `[0.01,-0.01,…]`; Sharpe with rf 0 = mean/SD×√252; Sortino uses only returns below rf; max drawdown of growth `1 → 1.1 → 0.88 → 0.99` = −0.2; beta 2 when portfolio = 2×SPY; alpha 0 when portfolio = SPY; Review Focus 1, 2, 5; benchmark alignment with a missing close; blend 60/40.
- [ ] Run → FAIL; implement; run → PASS; commit `feat: risk statistics`.

### Task 2: Period + performance view model

**Files:** Create `src/lib/dashboard/performance.ts` + test; modify `src/lib/dashboard/compute.ts` (remove `ChartRange`, `CHART_RANGES`, `chartPoints`, `periodReturns.ytd` stays for banners only if still used).

**Interfaces — Consumes:** Task 1. **Produces:**
- `type Period = "ytd" | "1y" | "3y" | "5y" | "all"`; `PERIOD_LABEL`; `availablePeriods(points, today): Period[]`; `parsePeriod(raw, available): Period`; `periodStart(period, today, firstDate): string`.
- `parseBenchmark(raw): Benchmark` (default SPY).
- `type Performance = { period; start; end; estimated; incomplete; twr; dollarGain; benchmarks: { id; label; return: number | null }[]; chart: { date; value; bench: number | null; estimated }[]; risk: { id; label; stats: RiskStats | null }[] (portfolio first, then each benchmark); riskFreeAvg: number | null }`
- `buildPerformance({ points, prices, rates, period, benchmark, today }): Performance` — chart bench line is flow-matched (see rulings).
- [ ] Tests: Review Focus 4; 3Y available exactly at 3 years; chart bench equals portfolio when returns match and flows apply to both; risk rows null-safe with missing AGG.
- [ ] FAIL → implement → PASS; commit.

### Task 3: Load data

**Files:** Modify `src/lib/dashboard/load.ts`, `src/types/database.ts` if needed.
- `DashboardData` gains `prices: Record<string, PricePoint[]>` (from the series start − 7 days) and `riskFree: { date; annualRate }[]`; drops `benchmarks: BenchmarkColumn[]` once the page no longer uses it.
- [ ] `npx tsc --noEmit` clean; commit.

### Task 4: Cards and page layout

**Files:** Create `src/components/dashboard/return-hero.tsx`, `risk-panel.tsx` (client: table + scatter), `period-controls.tsx`; modify `value-chart.tsx` (optional dashed `bench` series + legend + header with value/today's change), `src/app/(app)/dashboard/page.tsx`, `src/components/page-skeletons.tsx` if layout changes; delete `returns-table.tsx`; update `src/app/demo-screens/page.tsx` and `src/lib/demo/data.ts` (made-up prices/rates or a made-up `Performance`).
- Layout (lg): header row = title + period switch + benchmark select; portfolio tabs; banners; row 1 hero (1/3) + value chart (2/3); row 2 risk table + scatter (1/2 each); row 3 allocation (3/5) + equity style (2/5); row 4 sector (3/5) + regional (2/5); row 5 top exposures (full). Single column below lg.
- [ ] `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`; render demo screens and look at it (labels, overflow, scatter points/labels not colliding); commit.

### Task 5: Final review and hand-over

- [ ] Whole-branch review (opus), fix Critical/Important with tests, push `feature/performance-and-risk`, hand Joe test steps. No PR until Joe approves.
