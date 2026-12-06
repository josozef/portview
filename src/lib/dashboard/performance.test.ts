import { describe, expect, it } from "vitest";

import type { DailyPoint } from "@/lib/performance/series";

import { availablePeriods, buildPerformance, parseBenchmark, parsePeriod, periodStart } from "./performance";

function point(date: string, value: number, extra: Partial<DailyPoint> = {}): DailyPoint {
  return { date, value, flow: 0, lateFlow: 0, skip: false, estimated: false, incomplete: false, ...extra };
}

describe("periods", () => {
  it("offers 3Y only once the series covers three years", () => {
    expect(availablePeriods([point("2023-12-05", 1)], "2026-12-05")).toEqual(["ytd", "1y", "3y", "all"]);
    expect(availablePeriods([point("2023-12-06", 1)], "2026-12-05")).toEqual(["ytd", "1y", "all"]);
    expect(availablePeriods([point("2021-01-01", 1)], "2026-12-05")).toEqual(["ytd", "1y", "3y", "5y", "all"]);
    expect(availablePeriods([], "2026-12-05")).toEqual(["ytd", "1y", "all"]);
  });

  it("falls back to YTD for a period that isn't available", () => {
    expect(parsePeriod("3y", ["ytd", "1y", "all"])).toBe("ytd");
    expect(parsePeriod("nonsense", ["ytd", "1y", "all"])).toBe("ytd");
    expect(parsePeriod(undefined, ["ytd", "1y", "all"])).toBe("ytd");
    expect(parsePeriod("all", ["ytd", "1y", "all"])).toBe("all");
  });

  it("starts each period on the right date", () => {
    expect(periodStart("ytd", "2026-12-05")).toBe("2025-12-31");
    expect(periodStart("1y", "2026-12-05")).toBe("2025-12-05");
    expect(periodStart("3y", "2026-12-05")).toBe("2023-12-05");
    expect(periodStart("all", "2026-12-05")).toBe("0000-01-01");
  });

  it("parses the benchmark, defaulting to SPY", () => {
    expect(parseBenchmark("QQQ").id).toBe("QQQ");
    expect(parseBenchmark("60/40").id).toBe("60/40");
    expect(parseBenchmark("nope").id).toBe("SPY");
    expect(parseBenchmark(undefined).id).toBe("SPY");
  });
});

describe("buildPerformance", () => {
  const points = [point("2026-01-02", 100), point("2026-01-05", 110), point("2026-01-06", 160, { flow: 50 })];
  const prices = {
    SPY: [
      { date: "2026-01-02", close: 100 },
      { date: "2026-01-05", close: 110 },
      { date: "2026-01-06", close: 110 },
    ],
    QQQ: [
      { date: "2026-01-02", close: 200 },
      { date: "2026-01-05", close: 210 },
      { date: "2026-01-06", close: 220 },
    ],
  };

  it("charts cumulative returns: the portfolio time-weighted, benchmarks by price alone", () => {
    const perf = buildPerformance({ points, prices, rates: [], period: "ytd", benchmarkId: "SPY", today: "2026-01-06" });
    expect(perf.chart.map((c) => c.value)).toEqual([100, 110, 160]);
    // The $50 deposit on Jan 6 is not a return.
    perf.chart.forEach((c, i) => expect(c.portfolio).toBeCloseTo([0, 0.1, 0.1][i]));
    perf.chart.forEach((c, i) => expect(c.benches.SPY).toBeCloseTo([0, 0.1, 0.1][i]));
    perf.chart.forEach((c, i) => expect(c.benches.QQQ).toBeCloseTo([0, 0.05, 0.1][i]));
    expect(perf.chart.every((c) => c.benches["60/40"] === null)).toBe(true);
  });

  it("reports the period return, dollar gain and each benchmark's return", () => {
    const perf = buildPerformance({ points, prices, rates: [], period: "ytd", benchmarkId: "SPY", today: "2026-01-06" });
    expect(perf.twr).toBeCloseTo(0.1);
    expect(perf.dollarGain).toBeCloseTo(10);
    expect(perf.benchmarks.find((b) => b.id === "SPY")!.return).toBeCloseTo(0.1);
    expect(perf.benchmarks.find((b) => b.id === "QQQ")!.return).toBeCloseTo(0.1);
  });

  it("keeps risk rows null-safe when a benchmark has no prices", () => {
    const perf = buildPerformance({ points, prices, rates: [], period: "ytd", benchmarkId: "AGG", today: "2026-01-06" });
    expect(perf.risk.map((r) => r.id)).toEqual(["portfolio", "SPY", "QQQ", "AGG", "60/40"]);
    expect(perf.risk.find((r) => r.id === "AGG")!.stats).toBeNull();
    expect(perf.risk.find((r) => r.id === "60/40")!.stats).toBeNull();
    expect(perf.benchmarks.find((b) => b.id === "AGG")!.return).toBeNull();
    expect(perf.chart.every((c) => c.benches.SPY !== null)).toBe(true);
  });

  it("handles an empty series", () => {
    const perf = buildPerformance({ points: [], prices, rates: [], period: "ytd", benchmarkId: "SPY", today: "2026-01-06" });
    expect(perf.twr).toBeNull();
    expect(perf.chart).toEqual([]);
    expect(perf.risk[0].stats).toBeNull();
  });

  it("averages the risk-free rate over the period", () => {
    const perf = buildPerformance({
      points,
      prices,
      rates: [
        { date: "2026-01-01", annualRate: 0.04 },
        { date: "2026-01-06", annualRate: 0.05 },
      ],
      period: "ytd",
      benchmarkId: "SPY",
      today: "2026-01-06",
    });
    expect(perf.riskFreeAvg).toBeCloseTo(0.045);
  });
});

describe("buildPerformance market coverage", () => {
  it("starts the analysis where benchmark prices and rates begin", () => {
    const pts = [point("2024-06-03", 100), point("2024-12-02", 105), point("2024-12-03", 106)];
    const prices = {
      SPY: [
        { date: "2024-12-02", close: 100 },
        { date: "2024-12-03", close: 101 },
      ],
    };
    const perf = buildPerformance({
      points: pts,
      prices,
      rates: [{ date: "2024-12-02", annualRate: 0.04 }],
      period: "all",
      benchmarkId: "SPY",
      today: "2024-12-03",
    });
    expect(perf.start).toBe("2024-12-02");
    expect(perf.chart[0].date).toBe("2024-12-02");
  });

  it("hides risk figures for a portfolio with monthly points", () => {
    const pts = Array.from({ length: 30 }, (_, i) =>
      point(`${2024 + Math.floor((i + 11) / 12)}-${String(((i + 11) % 12) + 1).padStart(2, "0")}-15`, 100 + (i % 2 ? 3 : -2) + i),
    );
    const prices = { SPY: pts.map((p, i) => ({ date: p.date, close: 100 + i })) };
    const perf = buildPerformance({
      points: pts,
      prices,
      rates: [{ date: "2024-01-01", annualRate: 0.04 }],
      period: "all",
      benchmarkId: "SPY",
      today: "2027-06-30",
    });
    expect(perf.risk[0].stats?.volatility).toBeNull();
    expect(perf.risk[0].stats?.sharpe).toBeNull();
  });
});
