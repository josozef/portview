import { BENCHMARKS, benchmarkReturn, type Benchmark, type PricePoint } from "@/lib/market/benchmarks";
import { linkReturns } from "@/lib/performance/returns";
import { benchmarkDailyReturns, dailyRiskFree, tradingDaysBetween, portfolioDailyReturns, riskStats, type RiskStats } from "@/lib/performance/risk";
import type { DailyPoint } from "@/lib/performance/series";

import { sliceFrom, ytdStart } from "./compute";

export type Period = "ytd" | "1y" | "3y" | "5y" | "all";
export const PERIOD_LABEL: Record<Period, string> = { ytd: "YTD", "1y": "1Y", "3y": "3Y", "5y": "5Y", all: "Since start" };

const yearsBack = (today: string, n: number) => `${Number(today.slice(0, 4)) - n}${today.slice(4)}`;

export function periodStart(period: Period, today: string): string {
  switch (period) {
    case "ytd":
      return ytdStart(today);
    case "1y":
      return yearsBack(today, 1);
    case "3y":
      return yearsBack(today, 3);
    case "5y":
      return yearsBack(today, 5);
    default:
      return "0000-01-01";
  }
}

/** YTD, 1Y and Since start always; 3Y and 5Y once the series reaches back that far. */
export function availablePeriods(points: DailyPoint[], today: string): Period[] {
  const first = points[0]?.date;
  const covers = (n: number) => !!first && first <= yearsBack(today, n);
  return ["ytd", "1y", ...(covers(3) ? (["3y"] as const) : []), ...(covers(5) ? (["5y"] as const) : []), "all"];
}

export function parsePeriod(raw: string | undefined, available: Period[]): Period {
  return available.includes(raw as Period) ? (raw as Period) : "ytd";
}

export function parseBenchmark(raw: string | undefined): Benchmark {
  return BENCHMARKS.find((b) => b.id === raw) ?? BENCHMARKS[0];
}

export type ChartRow = { date: string; value: number; bench: number | null; estimated: boolean };
export type RiskRow = { id: string; label: string; stats: RiskStats | null };

export type Performance = {
  period: Period;
  benchmark: Benchmark;
  start: string | null;
  end: string | null;
  twr: number | null;
  dollarGain: number | null;
  estimated: boolean;
  incomplete: boolean;
  benchmarks: { id: string; label: string; return: number | null }[];
  chart: ChartRow[];
  /** Portfolio first, then each benchmark. */
  risk: RiskRow[];
  /** Average 3-month T-bill rate over the period, annual. */
  riskFreeAvg: number | null;
};

const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/**
 * The benchmark line for the value chart: the portfolio's starting value grown at the benchmark's
 * return, with the portfolio's deposits and withdrawals (and any rebaseline jump) added on the same
 * days. Null throughout when the benchmark has no prices for the period.
 */
function benchLine(slice: DailyPoint[], returns: Map<string, number>): (number | null)[] {
  if (!returns.size) return slice.map(() => null);
  const out: number[] = [slice[0].value];
  for (let i = 1; i < slice.length; i++) {
    const p = slice[i];
    const prev = out[i - 1];
    out.push(p.skip ? prev + (p.value - slice[i - 1].value) : prev * (1 + (returns.get(p.date) ?? 0)) + p.flow);
  }
  return out;
}

export function buildPerformance(args: {
  points: DailyPoint[];
  prices: Record<string, PricePoint[]>;
  rates: { date: string; annualRate: number }[];
  period: Period;
  benchmarkId: string;
  today: string;
}): Performance {
  const benchmark = parseBenchmark(args.benchmarkId);
  // Compare only where benchmark prices and T-bill rates exist; before that, benchmarks would be
  // flat and the risk-free rate 0.
  const firstOf = (dates: string[]) => (dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : null);
  const marketStart = [firstOf((args.prices.SPY ?? []).map((p) => p.date)), firstOf(args.rates.map((r) => r.date))].reduce<string>(
    (a, b) => (b && b > a ? b : a),
    "0000-01-01",
  );
  const wanted = periodStart(args.period, args.today);
  const slice = sliceFrom(
    args.points.filter((p) => p.date >= marketStart),
    wanted > marketStart ? wanted : marketStart,
  );
  const empty: Performance = {
    period: args.period,
    benchmark,
    start: null,
    end: null,
    twr: null,
    dollarGain: null,
    estimated: false,
    incomplete: false,
    benchmarks: BENCHMARKS.map((b) => ({ id: b.id, label: b.label, return: null })),
    chart: slice.map((p) => ({ date: p.date, value: p.value, bench: null, estimated: p.estimated })),
    risk: [{ id: "portfolio", label: "Portfolio", stats: null }, ...BENCHMARKS.map((b) => ({ id: b.id, label: b.label, stats: null }))],
    riskFreeAvg: null,
  };
  if (slice.length < 2) return empty;

  const start = slice[0].date;
  const end = slice[slice.length - 1].date;
  const dates = slice.map((p) => p.date);
  const days = daysBetween(start, end);
  const linked = linkReturns(slice);
  const rf = dailyRiskFree(args.rates, dates);
  const benchReturns = new Map(BENCHMARKS.map((b) => [b.id, benchmarkDailyReturns(b, args.prices, dates)]));
  const spy = benchReturns.get(BENCHMARKS[0].id) ?? [];
  const gaps = dates
    .slice(1)
    .map((d, i) => daysBetween(dates[i], d))
    .sort((a, b) => a - b);
  const sparse = gaps.length > 0 && gaps[Math.floor(gaps.length / 2)] > 4;
  const selected = new Map((benchReturns.get(benchmark.id) ?? []).map((x) => [x.date, x.r]));
  const line = benchLine(slice, selected);
  const returnDays = dates.slice(1);

  return {
    ...empty,
    start,
    end,
    twr: linked.twr,
    dollarGain: linked.dollarGain,
    estimated: linked.estimated,
    incomplete: linked.incomplete,
    benchmarks: BENCHMARKS.map((b) => ({ id: b.id, label: b.label, return: benchmarkReturn(b, args.prices, start, end) })),
    chart: slice.map((p, i) => ({ date: p.date, value: p.value, bench: line[i], estimated: p.estimated })),
    risk: [
      { id: "portfolio", label: "Portfolio", stats: riskStats(portfolioDailyReturns(slice), rf, days, spy, { sparse }) },
      ...BENCHMARKS.map((b) => {
        const rs = benchReturns.get(b.id) ?? [];
        return { id: b.id, label: b.label, stats: rs.length ? riskStats(rs, rf, days, spy, { sparse }) : null };
      }),
    ],
    riskFreeAvg: args.rates.length ? (returnDays.reduce((sum, d) => sum + (rf.get(d) ?? 0), 0) * 252) / tradingDaysBetween(start, end) : null,
  };
}
