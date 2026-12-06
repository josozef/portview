import { describe, expect, it } from "vitest";

import { exposure, lookThrough, perf } from "./fixtures";
import { fingerprint, needsRebuild, weightsOf } from "./fingerprint";
import { buildInsightInput, type InsightInput } from "./summary";

const input = () => buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: perf() });
const move = (i: InsightInput, symbol: string, by: number): InsightInput => ({ ...i, holdings: i.holdings.map((h) => (h.symbol === symbol ? { ...h, pct: h.pct + by } : h)) });

describe("needsRebuild", () => {
  const base = input();
  const stored = { fingerprint: fingerprint(base, "v1"), weights: weightsOf(base) };

  it("Final#3: small drift never triggers, even across a rounding edge", () => {
    expect(needsRebuild(stored, move(base, "GLD", 0.015), "v1")).toBe(false);
    expect(needsRebuild(stored, move(base, "GLD", -0.019), "v1")).toBe(false);
  });
  it("triggers past 2 points from the stored weight, on a new holding, or new knowledge", () => {
    expect(needsRebuild(stored, move(base, "GLD", 0.025), "v1")).toBe(true);
    expect(needsRebuild(stored, { ...base, holdings: [...base.holdings, { symbol: "IBIT", assetClass: "currencies", subClass: null, instrument: "fund", held: "long", exposure: "long", pct: 0.01 }] }, "v1")).toBe(true);
    expect(needsRebuild(stored, base, "v2")).toBe(true);
    expect(needsRebuild(null, base, "v1")).toBe(true);
  });
});
