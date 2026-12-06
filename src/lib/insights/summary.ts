import type { ExposureSummary } from "@/lib/allocation/exposure";
import type { ClassKey } from "@/lib/allocation/taxonomy";
import type { Performance } from "@/lib/dashboard/performance";
import type { LookThrough, StyleGrid } from "@/lib/lookthrough/compute";
import type { RiskStats } from "@/lib/performance/risk";
import type { SubClass } from "@/types/database";

import { MARKET_PORTFOLIO } from "./config";
import { computeGaps, type GuardrailGap } from "./guardrails";

export type InsightHolding = { symbol: string; assetClass: ClassKey; subClass: SubClass | null; side: "long" | "short"; pct: number };

export type InsightRisk = { id: string; label: string; stats: Omit<RiskStats, "annualised"> | null };

/**
 * What the model reads about one portfolio. Weights are fractions of total value. It holds no dollar
 * amounts, account names or identities, by construction: nothing with a `value` leaves this module.
 */
export type InsightInput = {
  period: { start: string | null; end: string | null };
  holdings: InsightHolding[];
  /** Largest single companies, held directly or through funds (look-through), as a share of total value. */
  topExposures: { symbol: string; pct: number; via: string[] }[];
  classes: { key: ClassKey; pct: number; marketPortfolio: number | null }[];
  cashPct: number;
  longPct: number;
  shortPct: number;
  commodityLinkedPct: number;
  sectors: { key: string; pct: number; benchmarkPct: number | null }[];
  regions: { key: string; pct: number; benchmarkPct: number | null }[];
  style: StyleGrid | null;
  risk: InsightRisk[];
  riskFreeAvg: number | null;
  gaps: GuardrailGap[];
};

const marketWeight = (key: ClassKey): number | null => (key in MARKET_PORTFOLIO ? MARKET_PORTFOLIO[key as keyof typeof MARKET_PORTFOLIO] : null);

export function buildInsightInput({ exposure, lookThrough, perf }: { exposure: ExposureSummary; lookThrough: LookThrough; perf: Performance }): InsightInput {
  const total = exposure.totalValue;
  const share = (v: number) => (total > 0 ? v / total : 0);

  // Manual accounts carry their display name as the symbol; the model gets a neutral label instead.
  const manualLabels = new Map<string, string>();
  const labelOf = (item: { symbol: string; manual?: boolean }) => {
    if (!item.manual) return item.symbol;
    if (!manualLabels.has(item.symbol)) manualLabels.set(item.symbol, `Manual account ${manualLabels.size + 1}`);
    return manualLabels.get(item.symbol)!;
  };
  const bySymbol = new Map<string, InsightHolding>();
  for (const [side, slices] of [["long", exposure.long], ["short", exposure.short]] as const) {
    for (const s of slices) {
      for (const item of s.items) {
        const symbol = labelOf(item);
        const k = `${side}:${symbol}`;
        const h = bySymbol.get(k) ?? { symbol, assetClass: s.assetClass, subClass: s.subClass, side, pct: 0 };
        h.pct += share(Math.abs(item.value));
        bySymbol.set(k, h);
      }
    }
  }
  const holdings = [...bySymbol.values()].sort((a, b) => b.pct - a.pct);

  const classPct = new Map<ClassKey, number>();
  for (const s of exposure.long) classPct.set(s.assetClass, (classPct.get(s.assetClass) ?? 0) + s.pct);
  if (exposure.cashPct) classPct.set("cash", (classPct.get("cash") ?? 0) + exposure.cashPct);
  const classes = [...classPct.entries()].map(([key, pct]) => ({ key, pct, marketPortfolio: marketWeight(key) }));
  if (holdings.length) {
    for (const key of Object.keys(MARKET_PORTFOLIO) as ClassKey[]) {
      if (!classPct.has(key)) classes.push({ key, pct: 0, marketPortfolio: marketWeight(key) });
    }
  }

  const weighted = (rows: LookThrough["sectors"]) =>
    rows.map((r) => ({ key: r.key, pct: r.pct, benchmarkPct: r.vsBenchmark === null ? null : r.pct - r.vsBenchmark }));

  const base: Omit<InsightInput, "gaps"> = {
    period: { start: perf.start, end: perf.end },
    holdings,
    topExposures: lookThrough.top.map((t) => ({ symbol: t.symbol, pct: share(t.value), via: t.via })),
    classes,
    cashPct: exposure.cashPct,
    longPct: exposure.longPct,
    shortPct: exposure.shortPct,
    commodityLinkedPct: exposure.commodityLinkedPct,
    sectors: weighted(lookThrough.sectors),
    regions: weighted(lookThrough.regions),
    style: lookThrough.style,
    risk: perf.risk.map((r) => ({ id: r.id, label: r.label, stats: r.stats ? omitAnnualised(r.stats) : null })),
    riskFreeAvg: perf.riskFreeAvg,
  };
  return { ...base, gaps: computeGaps(base) };
}

function omitAnnualised(s: RiskStats): Omit<RiskStats, "annualised"> {
  const rest: Partial<RiskStats> = { ...s };
  delete rest.annualised;
  return rest as Omit<RiskStats, "annualised">;
}
