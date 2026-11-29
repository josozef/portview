export type Benchmark = { id: string; label: string; blend?: Record<string, number> };
export type PricePoint = { date: string; close: number };

export const BENCHMARKS: Benchmark[] = [
  { id: "SPY", label: "S&P 500 (SPY)" },
  { id: "QQQ", label: "Nasdaq-100 (QQQ)" },
  { id: "AGG", label: "US bonds (AGG)" },
  { id: "60/40", label: "60/40 (SPY/AGG)", blend: { SPY: 0.6, AGG: 0.4 } },
];

export const BENCHMARK_SYMBOLS = ["SPY", "QQQ", "AGG"];

/** Closes from the last one on or before `start` through `end`, sorted. */
function window(prices: PricePoint[], start: string, end: string): PricePoint[] {
  const sorted = [...prices].sort((a, b) => a.date.localeCompare(b.date));
  const baseIndex = sorted.findLastIndex((p) => p.date <= start);
  return sorted.slice(Math.max(baseIndex, 0)).filter((p) => p.date <= end);
}

/** Total return of an adjusted-close series over [start, end]. */
export function seriesReturn(prices: PricePoint[], start: string, end: string): number | null {
  const w = window(prices, start, end);
  if (w.length < 2) return w.length === 1 ? 0 : null;
  return w[w.length - 1].close / w[0].close - 1;
}

/** Daily-rebalanced blend: each day's return is the weighted sum of constituent returns. */
function blendReturn(prices: Record<string, PricePoint[]>, weights: Record<string, number>, start: string, end: string): number | null {
  const symbols = Object.keys(weights);
  const bySymbol = symbols.map((s) => new Map(window(prices[s] ?? [], start, end).map((p) => [p.date, p.close])));
  const dates = [...bySymbol[0].keys()].filter((d) => bySymbol.every((m) => m.has(d))).sort();
  if (dates.length < 2) return dates.length === 1 ? 0 : null;
  let growth = 1;
  for (let i = 1; i < dates.length; i++) {
    const r = symbols.reduce((sum, s, k) => sum + weights[s] * (bySymbol[k].get(dates[i])! / bySymbol[k].get(dates[i - 1])! - 1), 0);
    growth *= 1 + r;
  }
  return growth - 1;
}

export function benchmarkReturn(b: Benchmark, prices: Record<string, PricePoint[]>, start: string, end: string): number | null {
  return b.blend ? blendReturn(prices, b.blend, start, end) : seriesReturn(prices[b.id] ?? [], start, end);
}
