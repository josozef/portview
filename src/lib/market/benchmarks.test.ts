import { describe, expect, it } from "vitest";

import { BENCHMARKS, benchmarkReturn, seriesReturn } from "./benchmarks";

describe("seriesReturn", () => {
  it("chain-links a price series", () => {
    const prices = [
      { date: "2026-01-02", close: 100 },
      { date: "2026-01-05", close: 105 },
      { date: "2026-01-06", close: 110.25 },
    ];
    expect(seriesReturn(prices, "2026-01-02", "2026-01-06")).toBeCloseTo(0.1025, 12);
  });

  it("uses the last close on or before the start date", () => {
    const prices = [
      { date: "2025-12-31", close: 100 },
      { date: "2026-01-02", close: 110 },
    ];
    expect(seriesReturn(prices, "2026-01-01", "2026-01-02")).toBeCloseTo(0.1, 12);
  });

  it("is null without data", () => {
    expect(seriesReturn([], "2026-01-01", "2026-01-02")).toBeNull();
  });
});

describe("benchmarkReturn", () => {
  const prices = {
    SPY: [
      { date: "d1", close: 100 },
      { date: "d2", close: 110 },
    ],
    AGG: [
      { date: "d1", close: 50 },
      { date: "d2", close: 50 },
    ],
  };

  it("rebalances a blend daily", () => {
    const blend = BENCHMARKS.find((b) => b.id === "60/40")!;
    expect(benchmarkReturn(blend, prices, "d1", "d2")).toBeCloseTo(0.06, 12);
  });

  it("returns a single-symbol benchmark", () => {
    expect(benchmarkReturn(BENCHMARKS[0], prices, "d1", "d2")).toBeCloseTo(0.1, 12);
  });
});
