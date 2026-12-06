import type { ExposureItem, ExposureSummary, InstrumentFacts } from "@/lib/allocation/exposure";
import type { ClassKey } from "@/lib/allocation/taxonomy";
import type { Performance } from "@/lib/dashboard/performance";
import type { LookThrough, StyleGrid } from "@/lib/lookthrough/compute";
import type { RiskStats } from "@/lib/performance/risk";
import type { SubClass } from "@/types/database";

import { ACTIVITY_DAYS, type MarketMove, type RecentMove } from "./activity";
import { MARKET_PORTFOLIO } from "./config";
import { computeGaps, type GuardrailGap } from "./guardrails";

export type InstrumentLabel = "stock" | "fund" | "inverse fund" | "call option" | "put option" | "future" | "bond" | "manual account" | "other";

/**
 * One holding as the model reads it. `held` is how it is owned (short = sold); `exposure` is which way it
 * moves the portfolio. They differ for inverse funds and puts: a bought put is held long, short exposure.
 * `gainsIf` is the payoff in words, computed here so the model never infers direction.
 */
export type InsightHolding = {
  symbol: string;
  name?: string;
  instrument: InstrumentLabel;
  held: "long" | "short";
  exposure: "long" | "short";
  assetClass: ClassKey;
  subClass: SubClass | null;
  pct: number;
  gainsIf?: string;
  /** Options: months until the nearest expiry in the group (0 = this month). Short-dated = near-term view. */
  monthsToExpiry?: number;
};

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
  /** Buys and sells in the last `recentWindowDays` days, netted per holding (relative sizes only). */
  recentMoves: RecentMove[];
  recentWindowDays: number;
  /** Benchmark moves over the last one and three months: the backdrop for recent moves. */
  market: MarketMove[];
  gaps: GuardrailGap[];
};

export type InsightActivity = { moves: RecentMove[]; market: MarketMove[]; today: string };

function monthsUntil(date: string, today: string): number {
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = date.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

const marketWeight = (key: ClassKey): number | null => (key in MARKET_PORTFOLIO ? MARKET_PORTFOLIO[key as keyof typeof MARKET_PORTFOLIO] : null);

export function buildInsightInput({
  exposure,
  lookThrough,
  perf,
  activity,
}: {
  exposure: ExposureSummary;
  lookThrough: LookThrough;
  perf: Performance;
  activity?: InsightActivity;
}): InsightInput {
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
        const base = describeHolding(item, labelOf(item), s.assetClass);
        const k = `${side}:${base.symbol}`;
        const h = bySymbol.get(k) ?? { ...base, exposure: side, assetClass: s.assetClass, subClass: s.subClass, pct: 0 };
        h.pct += share(Math.abs(item.value));
        const expires = item.facts?.expiresOn;
        if (expires && activity) {
          const months = monthsUntil(expires, activity.today);
          h.monthsToExpiry = h.monthsToExpiry === undefined ? months : Math.min(h.monthsToExpiry, months);
        }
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
    recentMoves: activity?.moves ?? [],
    recentWindowDays: ACTIVITY_DAYS,
    market: activity?.market ?? [],
  };
  return { ...base, gaps: computeGaps(base) };
}

function omitAnnualised(s: RiskStats): Omit<RiskStats, "annualised"> {
  const rest: Partial<RiskStats> = { ...s };
  delete rest.annualised;
  return rest as Omit<RiskStats, "annualised">;
}

type HoldingFacts = Pick<InsightHolding, "symbol" | "name" | "instrument" | "held" | "gainsIf">;

/** Options are grouped per underlying and type ("KRE put"), so strikes and expiries don't split them. */
export function describeHolding(item: ExposureItem, symbol: string, assetClass: ClassKey): HoldingFacts {
  const f = item.facts;
  if (item.manual || !f) return { symbol, instrument: item.manual ? "manual account" : "other", held: "long" };
  const instrument = instrumentOf(f);
  const shown = f.kind === "option" && f.underlying && f.optionType ? `${f.underlying} ${f.optionType}` : symbol;
  const out: HoldingFacts = { symbol: shown, instrument, held: f.held, gainsIf: gainsIf(f, shown, assetClass) };
  if (f.name) out.name = f.name;
  return out;
}

function instrumentOf(f: InstrumentFacts): InstrumentLabel {
  switch (f.kind) {
    case "stock":
      return "stock";
    case "etf":
    case "mutual_fund":
      return f.inverse ? "inverse fund" : "fund";
    case "option":
      return f.optionType === "put" ? "put option" : "call option";
    case "future":
      return "future";
    case "bond":
      return "bond";
    default:
      return "other";
  }
}

function gainsIf(f: InstrumentFacts, symbol: string, assetClass: ClassKey): string {
  const sold = f.held === "short";
  if (f.kind === "option") {
    const u = f.underlying ?? symbol;
    if (f.optionType === "put") {
      return sold
        ? `${u} stays above the strike (a sold put: collects premium, obliged to buy ${u} if it falls)`
        : `${u} falls (a bought put: a directional bet or hedge against ${u}, not an income trade)`;
    }
    return sold
      ? `${u} stays below the strike (a sold call: collects premium, gives up gains above the strike)`
      : `${u} rises (a bought call: a leveraged bet on ${u} with limited loss)`;
  }
  if (f.kind === "future") {
    const u = f.underlying ?? symbol;
    return sold ? `${u} falls (a short future)` : `${u} rises (a long future)`;
  }
  // Funds, stocks and bonds: net direction is held side flipped once for an inverse fund.
  const betsOnRise = f.inverse === sold;
  if (f.inverse) {
    const what = assetClass === "bonds" ? "bond prices" : "the index it tracks";
    const tail = assetClass === "bonds" ? (betsOnRise ? ", that is if yields fall" : ", that is if yields rise") : "";
    return `${what} ${betsOnRise ? "rise" : "fall"}${tail} (${sold ? "a short position in an inverse fund" : "a long position in an inverse fund"})`;
  }
  if (assetClass === "bonds") return sold ? `bond prices fall, that is if yields rise (sold short)` : `bond prices rise, that is if yields fall`;
  return sold ? `${symbol} falls (sold short)` : `${symbol} rises`;
}
