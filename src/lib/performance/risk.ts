import type { Benchmark, PricePoint } from "@/lib/market/benchmarks";

import { annualize, dailyReturn } from "./returns";
import type { DailyPoint } from "./series";

export type DatedReturn = { date: string; r: number };

export type RiskStats = {
  totalReturn: number;
  /** Annualised (geometric) when the period is a year or longer, otherwise the plain period return. */
  periodReturn: number;
  annualised: boolean;
  volatility: number | null;
  downsideDeviation: number | null;
  sharpe: number | null;
  sortino: number | null;
  maxDrawdown: number | null;
  /** vs SPY only. */
  beta: number | null;
  alpha: number | null;
};

/** Fewer daily returns than this and the risk figures are noise. */
export const MIN_RETURNS = 20;
const TRADING_DAYS = 252;

/** Daily returns of the portfolio series; rebaseline days and days without a return are left out. */
export function portfolioDailyReturns(points: DailyPoint[]): DatedReturn[] {
  const out: DatedReturn[] = [];
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p.skip) continue;
    const r = dailyReturn(points[i - 1].value, p.value, p.flow, p.lateFlow);
    if (r !== null) out.push({ date: p.date, r });
  }
  return out;
}

/**
 * For each of `dates` (sorted ascending), the value of the last item dated on or before it, or
 * null before the first. One forward pass over both lists.
 */
function onOrBefore<T>(items: T[], dateOf: (t: T) => string, dates: string[]): (T | null)[] {
  const sorted = [...items].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const out: (T | null)[] = [];
  let i = -1;
  for (const d of dates) {
    while (i + 1 < sorted.length && dateOf(sorted[i + 1]) <= d) i++;
    out.push(i < 0 ? null : sorted[i]);
  }
  return out;
}

/**
 * Benchmark returns between consecutive `dates` (the portfolio's point dates), from the close
 * on or before each date. Blends weight their constituents' interval returns. Intervals without
 * both closes for every constituent are left out.
 */
export function benchmarkDailyReturns(b: Benchmark, prices: Record<string, PricePoint[]>, dates: string[]): DatedReturn[] {
  const weights = b.blend ?? { [b.id]: 1 };
  const legs = Object.entries(weights).map(([symbol, w]) => ({
    w,
    closes: onOrBefore(prices[symbol] ?? [], (p) => p.date, dates).map((p) => p?.close ?? null),
  }));
  const out: DatedReturn[] = [];
  for (let i = 1; i < dates.length; i++) {
    let r = 0;
    let ok = true;
    for (const { w, closes } of legs) {
      const c0 = closes[i - 1];
      const c1 = closes[i];
      if (c0 === null || c1 === null || c0 <= 0) {
        ok = false;
        break;
      }
      r += w * (c1 / c0 - 1);
    }
    if (ok) out.push({ date: dates[i], r });
  }
  return out;
}

/** Weekdays after `from` up to and including `to` (at least 1). */
export function tradingDaysBetween(from: string, to: string): number {
  let n = 0;
  for (let d = new Date(`${from}T12:00:00Z`); ; ) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.toISOString().slice(0, 10) > to) break;
    if (d.getUTCDay() % 6 !== 0) n++;
  }
  return Math.max(n, 1);
}

/**
 * The risk-free return for the interval ending on each date: the 3-month T-bill rate on or before
 * that date, per trading day, times the trading days since the previous date (0 for the first date
 * and before the first rate).
 */
export function dailyRiskFree(rates: { date: string; annualRate: number }[], dates: string[]): Map<string, number> {
  const sorted = [...dates].sort();
  const rateOn = onOrBefore(rates, (r) => r.date, sorted);
  const out = new Map<string, number>();
  sorted.forEach((d, i) => {
    const rate = rateOn[i];
    out.set(d, i === 0 || !rate ? 0 : (rate.annualRate / TRADING_DAYS) * tradingDaysBetween(sorted[i - 1], d));
  });
  return out;
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

function sampleSd(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

function maxDrawdown(returns: number[]): number | null {
  if (!returns.length) return null;
  let growth = 1;
  let peak = 1;
  let worst = 0;
  for (const r of returns) {
    growth *= 1 + r;
    peak = Math.max(peak, growth);
    worst = Math.min(worst, growth / peak - 1);
  }
  return worst;
}

/** Beta (sample covariance ÷ variance) and Jensen's alpha, annualised arithmetically, on matching days. */
function betaAlpha(returns: DatedReturn[], spy: DatedReturn[], rf: Map<string, number>): { beta: number | null; alpha: number | null } {
  const spyByDate = new Map(spy.map((x) => [x.date, x.r]));
  const pairs = returns
    .filter((x) => spyByDate.has(x.date))
    .map((x) => ({ p: x.r - (rf.get(x.date) ?? 0), s: spyByDate.get(x.date)! - (rf.get(x.date) ?? 0) }));
  if (pairs.length < MIN_RETURNS) return { beta: null, alpha: null };
  const mp = mean(pairs.map((x) => x.p));
  const ms = mean(pairs.map((x) => x.s));
  const cov = pairs.reduce((sum, x) => sum + (x.p - mp) * (x.s - ms), 0) / (pairs.length - 1);
  const variance = pairs.reduce((sum, x) => sum + (x.s - ms) ** 2, 0) / (pairs.length - 1);
  if (!(variance > 0)) return { beta: null, alpha: null };
  const beta = cov / variance;
  return { beta, alpha: (mp - beta * ms) * TRADING_DAYS };
}

/**
 * Risk figures from daily returns. Volatility, Sharpe and Sortino annualise arithmetically
 * (× 252, × √252) so short periods stay comparable; `days` is the calendar length of the period.
 * `sparse` marks a series whose points are days apart (manual entries), which gets no risk figures.
 */
export function riskStats(
  returns: DatedReturn[],
  rf: Map<string, number>,
  days: number,
  spy?: DatedReturn[],
  opts: { sparse?: boolean } = {},
): RiskStats {
  const rs = returns.map((x) => x.r);
  const totalReturn = rs.reduce((g, r) => g * (1 + r), 1) - 1;
  const annualised = days >= 365;
  const base = {
    totalReturn,
    periodReturn: annualised ? annualize(totalReturn, days) : totalReturn,
    annualised,
    maxDrawdown: maxDrawdown(rs),
  };
  // Daily annualisation (× 252) is wrong for weekly or monthly points, so give no figures.
  if (rs.length < MIN_RETURNS || opts.sparse)
    return { ...base, volatility: null, downsideDeviation: null, sharpe: null, sortino: null, beta: null, alpha: null };

  const excess = returns.map((x) => x.r - (rf.get(x.date) ?? 0));
  const meanExcess = mean(excess) * TRADING_DAYS;
  const volatility = sampleSd(rs) * Math.sqrt(TRADING_DAYS);
  const downsideDeviation = Math.sqrt(excess.reduce((s, e) => s + Math.min(0, e) ** 2, 0) / excess.length) * Math.sqrt(TRADING_DAYS);
  const ba = spy ? betaAlpha(returns, spy, rf) : { beta: null, alpha: null };
  return {
    ...base,
    volatility,
    downsideDeviation,
    sharpe: volatility > 1e-12 ? meanExcess / volatility : null,
    sortino: downsideDeviation > 1e-12 ? meanExcess / downsideDeviation : null,
    ...ba,
  };
}
