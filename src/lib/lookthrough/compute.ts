import type { FundHolding, ShownRegion, SizeWeights } from "@/types/database";

export type FundLite = {
  symbol: string;
  usable: boolean;
  sector_weights: Record<string, number>;
  region_weights: Partial<Record<ShownRegion, number>>;
  size_weights: Partial<SizeWeights>;
  holdings: FundHolding[];
  source_updated_at: string | null;
};

export type ProfileLite = { symbol: string; name: string | null; sector: string | null; region: ShownRegion | null; market_cap: number | null };

export type LookThroughInput = { symbol: string; kind: "stock" | "etf" | "mutual_fund"; value: number };

export type Weighted = { key: string; value: number; pct: number; vsBenchmark: number | null };

export type TopExposure = { symbol: string; name: string | null; value: number; pct: number; via: string[] };

export type LookThrough = {
  equityTotal: number;
  /** Share of equity value with look-through data. */
  coverage: number;
  sectors: Weighted[];
  regions: Weighted[];
  size: { large: number; mid: number; small: number; unclassified: number };
  top: TopExposure[];
  benchmarkAvailable: boolean;
  /** Oldest data date among the funds used. */
  refreshedAt: string | null;
};

export const UNCLASSIFIED = "Unclassified";
const TOP_COUNT = 10;
const LARGE_CAP = 10e9;
const MID_CAP = 2e9;

/** EODHD names a few sectors differently for funds and for single stocks; show one name. */
const SECTOR_ALIASES: Record<string, string> = {
  "Consumer Cyclicals": "Consumer Cyclical",
  Financial: "Financial Services",
  "Health Care": "Healthcare",
  Materials: "Basic Materials",
  "Information Technology": "Technology",
  "Consumer Staples": "Consumer Defensive",
  "Consumer Discretionary": "Consumer Cyclical",
};

export function sectorName(name: string): string {
  const trimmed = name.trim();
  return SECTOR_ALIASES[trimmed] ?? trimmed;
}

function bySectorName(weights: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, w] of Object.entries(weights)) out[sectorName(k)] = (out[sectorName(k)] ?? 0) + w;
  return out;
}

function addTo(map: Map<string, number>, key: string, value: number) {
  if (value) map.set(key, (map.get(key) ?? 0) + value);
}

/** Spread `value` over weights (fractions); whatever the weights don't cover goes to Unclassified. */
function spread(map: Map<string, number>, weights: Record<string, number | undefined>, value: number) {
  const entries = Object.entries(weights).filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > 0);
  const sum = entries.reduce((s, [, w]) => s + w, 0);
  const scale = sum > 1 ? 1 / sum : 1;
  for (const [k, w] of entries) addTo(map, k, value * w * scale);
  if (sum < 1) addTo(map, UNCLASSIFIED, value * (1 - sum));
}

function ranked(map: Map<string, number>, total: number, benchmark?: Record<string, number>): Weighted[] {
  return [...map.entries()]
    .map(([key, value]) => {
      const pct = total > 0 ? value / total : 0;
      const vsBenchmark = benchmark && key !== UNCLASSIFIED ? pct - (benchmark[key] ?? 0) : null;
      return { key, value, pct, vsBenchmark };
    })
    .sort((a, b) => Number(a.key === UNCLASSIFIED) - Number(b.key === UNCLASSIFIED) || b.value - a.value);
}

/**
 * Equity exposure seen through funds: sectors (with the gap to the S&P 500 when SPY's data is
 * available), regions, size, and the largest single names. Positions without data count as
 * Unclassified everywhere.
 */
export function buildLookThrough(
  inputs: LookThroughInput[],
  funds: Map<string, FundLite>,
  profiles: Map<string, ProfileLite>,
  benchmark: FundLite | null,
): LookThrough {
  const sectors = new Map<string, number>();
  const regions = new Map<string, number>();
  const size = new Map<string, number>();
  const top = new Map<string, { name: string | null; value: number; via: string[] }>();
  let equityTotal = 0;
  let covered = 0;
  let refreshedAt: string | null = null;

  const addTop = (symbol: string, name: string | null, value: number, via: string) => {
    const t = top.get(symbol) ?? { name, value: 0, via: [] };
    t.value += value;
    t.name ??= name;
    if (!t.via.includes(via)) t.via.push(via);
    top.set(symbol, t);
  };

  const sorted = [...inputs].filter((i) => i.value > 0).sort((a, b) => Number(b.kind === "stock") - Number(a.kind === "stock"));
  for (const p of sorted) {
    const symbol = p.symbol.trim().toUpperCase();
    equityTotal += p.value;
    if (p.kind === "stock") {
      const prof = profiles.get(symbol);
      addTop(symbol, prof?.name ?? null, p.value, "direct");
      // A row that only ever failed to refresh has no data at all.
      if (!prof || (prof.sector === null && prof.region === null && prof.market_cap === null)) {
        for (const m of [sectors, regions, size]) addTo(m, UNCLASSIFIED, p.value);
        continue;
      }
      covered += p.value;
      addTo(sectors, prof.sector ? sectorName(prof.sector) : UNCLASSIFIED, p.value);
      addTo(regions, prof.region ?? UNCLASSIFIED, p.value);
      const cap = prof.market_cap;
      addTo(size, cap === null ? UNCLASSIFIED : cap >= LARGE_CAP ? "large" : cap >= MID_CAP ? "mid" : "small", p.value);
      continue;
    }
    const fund = funds.get(symbol);
    if (!fund?.usable) {
      for (const m of [sectors, regions, size]) addTo(m, UNCLASSIFIED, p.value);
      continue;
    }
    covered += p.value;
    if (fund.source_updated_at && (!refreshedAt || fund.source_updated_at < refreshedAt)) refreshedAt = fund.source_updated_at;
    spread(sectors, bySectorName(fund.sector_weights), p.value);
    spread(regions, fund.region_weights, p.value);
    spread(size, fund.size_weights, p.value);
    for (const h of fund.holdings) if (h.weight > 0) addTop(h.symbol, h.name, p.value * h.weight, symbol);
  }

  const share = (v: number) => (equityTotal > 0 ? v / equityTotal : 0);
  return {
    equityTotal,
    coverage: share(covered),
    sectors: ranked(sectors, equityTotal, benchmark?.usable ? bySectorName(benchmark.sector_weights) : undefined),
    regions: ranked(regions, equityTotal),
    size: {
      large: share(size.get("large") ?? 0),
      mid: share(size.get("mid") ?? 0),
      small: share(size.get("small") ?? 0),
      unclassified: share(size.get(UNCLASSIFIED) ?? 0),
    },
    top: [...top.entries()]
      .map(([symbol, t]) => ({ symbol, name: t.name, value: t.value, pct: share(t.value), via: t.via }))
      .sort((a, b) => b.value - a.value)
      .slice(0, TOP_COUNT),
    benchmarkAvailable: !!benchmark?.usable,
    refreshedAt,
  };
}
