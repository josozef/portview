import { describe, expect, it } from "vitest";

import { exposure, lookThrough, perf } from "./fixtures";
import { fingerprint } from "./fingerprint";
import { buildInsightInput, type InsightInput } from "./summary";

const input = () => buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: perf() });
const withPct = (i: InsightInput, symbol: string, pct: number): InsightInput => ({
  ...i,
  holdings: i.holdings.map((h) => (h.symbol === symbol ? { ...h, pct } : h)),
});

describe("fingerprint", () => {
  it("ignores small weight moves and risk numbers", () => {
    const a = input();
    const b = { ...withPct(a, "TBF", a.holdings.find((h) => h.symbol === "TBF")!.pct + 0.003), riskFreeAvg: 0.01 };
    expect(fingerprint(b, "v1")).toBe(fingerprint(a, "v1"));
  });

  it("changes when a holding is added or knowledge changes, not on weights", () => {
    const a = input();
    const fp = fingerprint(a, "v1");
    expect(fingerprint({ ...a, holdings: [...a.holdings, { symbol: "IBIT", assetClass: "currencies", subClass: null, instrument: "fund", held: "long", exposure: "long", pct: 0.03 }] }, "v1")).not.toBe(fp);
    expect(fingerprint(withPct(a, "GLD", 0.3), "v1")).toBe(fp);
    expect(fingerprint(a, "v2")).not.toBe(fp);
  });
});
