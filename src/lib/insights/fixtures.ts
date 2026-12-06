import type { ExposureSummary } from "@/lib/allocation/exposure";
import type { Performance } from "@/lib/dashboard/performance";
import type { LookThrough } from "@/lib/lookthrough/compute";
import type { RiskStats } from "@/lib/performance/risk";

/** Made-up test data (never real balances). Dollar values are odd numbers so tests can spot leaks. */
export const TOTAL = 123457.89;

export function stats(p: Partial<RiskStats> = {}): RiskStats {
  return {
    totalReturn: 0.1,
    periodReturn: 0.1,
    annualised: true,
    volatility: 0.15,
    downsideDeviation: 0.1,
    sharpe: 0.8,
    sortino: 1.1,
    maxDrawdown: -0.12,
    beta: 1,
    alpha: 0,
    ...p,
  };
}

export function exposure(p: Partial<ExposureSummary> = {}): ExposureSummary {
  return {
    totalValue: TOTAL,
    cash: 6172.89,
    cashPct: 6172.89 / TOTAL,
    cashItems: [],
    long: [
      { assetClass: "equities", subClass: null, value: 86419.53, pct: 86419.53 / TOTAL, items: [{ symbol: "SPY", value: 61728.94 }, { symbol: "QQQ", value: 24690.59 }] },
      { assetClass: "commodities", subClass: "precious_metals", value: 24691.58, pct: 24691.58 / TOTAL, items: [{ symbol: "GLD", value: 24691.58 }] },
    ],
    short: [{ assetClass: "bonds", subClass: null, value: 6173.89, pct: 6173.89 / TOTAL, items: [{ symbol: "TBF", value: 6173.89 }] }],
    longPct: 111111.11 / TOTAL,
    shortPct: 6173.89 / TOTAL,
    netPct: 0.85,
    grossPct: 0.95,
    commodityLinked: 0,
    commodityLinkedPct: 0,
    autoClassified: [],
    unclassifiedValue: 0,
    unclassifiedPct: 0,
    ...p,
  } as ExposureSummary;
}

export function lookThrough(p: Partial<LookThrough> = {}): LookThrough {
  return {
    equityTotal: 86419.53,
    coverage: 1,
    sectors: [
      { key: "Technology", value: 51234.57, pct: 0.4, vsBenchmark: 0.22 },
      { key: "Energy", value: 3456.79, pct: 0.03, vsBenchmark: -0.01 },
    ],
    regions: [{ key: "United States", value: 80000.01, pct: 0.95, vsBenchmark: 0.05 }],
    size: { large: 0.9, mid: 0.08, small: 0.02, unclassified: 0 },
    style: null,
    top: [],
    benchmarkAvailable: true,
    refreshedAt: null,
    ...p,
  };
}

export function perf(p: Partial<Performance> = {}): Performance {
  return {
    period: "1y",
    benchmark: { id: "SPY", label: "S&P 500 (SPY)" },
    start: "2025-12-05",
    end: "2026-12-04",
    twr: 0.1,
    dollarGain: 11111.17,
    estimated: false,
    incomplete: false,
    benchmarks: [],
    chart: [],
    risk: [
      { id: "portfolio", label: "Portfolio", stats: stats() },
      { id: "SPY", label: "S&P 500 (SPY)", stats: stats() },
      { id: "60/40", label: "60/40 (SPY/AGG)", stats: stats({ volatility: 0.1, beta: 0.6 }) },
    ],
    riskFreeAvg: 0.04,
    ...p,
  };
}
