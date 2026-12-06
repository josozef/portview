import { describe, expect, it } from "vitest";

import { stats } from "./fixtures";
import { computeGaps } from "./guardrails";
import type { InsightInput } from "./summary";

function base(p: Partial<Omit<InsightInput, "gaps">> = {}): Omit<InsightInput, "gaps"> {
  return {
    period: { start: null, end: null },
    holdings: [{ symbol: "SPY", assetClass: "equities", subClass: null, instrument: "fund", held: "long", exposure: "long", pct: 0.05 }],
    topExposures: [],
    classes: [],
    cashPct: 0,
    longPct: 1,
    shortPct: 0,
    commodityLinkedPct: 0,
    sectors: [],
    regions: [],
    style: null,
    risk: [],
    riskFreeAvg: null,
    recentMoves: [],
    recentWindowDays: 30,
    market: [],
    ...p,
  };
}
const company = (pct: number) => ({ symbol: "NVDA", pct, via: ["Direct", "QQQ"] });
const risk = (portfolio: Parameters<typeof stats>[0]) => [
  { id: "portfolio", label: "Portfolio", stats: stats(portfolio) },
  { id: "SPY", label: "SPY", stats: stats({ volatility: 0.15 }) },
  { id: "60/40", label: "60/40", stats: stats({ volatility: 0.1 }) },
];

describe("computeGaps", () => {
  it("flags a single company over 10% but not one under", () => {
    expect(computeGaps(base({ topExposures: [company(0.12)] }))).toContainEqual(
      expect.objectContaining({ id: "holding:NVDA", kind: "holding", severity: "warn", direction: "over" }),
    );
    expect(computeGaps(base({ topExposures: [company(0.09)] }))).toEqual([]);
  });

  it("does not flag a diversified fund for size alone", () => {
    expect(computeGaps(base({ holdings: [{ symbol: "VTI", assetClass: "equities", subClass: null, instrument: "fund", held: "long", exposure: "long", pct: 0.4 }] }))).toEqual([]);
  });

  it("flags a sector above twice its benchmark weight", () => {
    const gaps = computeGaps(base({ sectors: [{ key: "Technology", pct: 0.4, benchmarkPct: 0.18 }] }));
    expect(gaps).toContainEqual(expect.objectContaining({ id: "sector:Technology", severity: "warn" }));
  });

  it("flags classes far from the market portfolio, both ways", () => {
    const gaps = computeGaps(
      base({
        classes: [
          { key: "equities", pct: 0.8, marketPortfolio: 0.498 },
          { key: "commodities", pct: 0.2, marketPortfolio: 0.036 },
          { key: "bonds", pct: 0, marketPortfolio: 0.427 },
        ],
      }),
    );
    expect(gaps).toContainEqual(expect.objectContaining({ id: "class:equities", direction: "over" }));
    expect(gaps).toContainEqual(expect.objectContaining({ id: "class:commodities", direction: "over" }));
    expect(gaps).toContainEqual(expect.objectContaining({ id: "class:bonds", direction: "under" }));
  });

  it("reads volatility as risky against SPY and cautious against 60/40", () => {
    expect(computeGaps(base({ risk: risk({ volatility: 0.3 }) }))).toContainEqual(expect.objectContaining({ kind: "volatility", direction: "risky" }));
    expect(computeGaps(base({ risk: risk({ volatility: 0.04 }) }))).toContainEqual(expect.objectContaining({ kind: "volatility", direction: "cautious" }));
  });

  it("flags a high beta", () => {
    expect(computeGaps(base({ risk: risk({ beta: 1.4 }) }))).toContainEqual(expect.objectContaining({ kind: "beta", direction: "risky" }));
  });
});
