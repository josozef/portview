import { describe, expect, it } from "vitest";

import type { Benchmark } from "@/lib/market/benchmarks";

import { benchmarkDailyReturns, dailyRiskFree, portfolioDailyReturns, riskStats, type DatedReturn } from "./risk";
import type { DailyPoint } from "./series";

const day = (i: number) => `2026-01-${String(i + 1).padStart(2, "0")}`;
const dated = (rs: number[]): DatedReturn[] => rs.map((r, i) => ({ date: day(i), r }));
const repeat = (pattern: number[], times: number) => Array.from({ length: times }, () => pattern).flat();
const noRf = new Map<string, number>();

function point(date: string, value: number, extra: Partial<DailyPoint> = {}): DailyPoint {
  return { date, value, flow: 0, lateFlow: 0, skip: false, estimated: false, incomplete: false, ...extra };
}

describe("portfolioDailyReturns", () => {
  it("skips rebaseline days and days without a return", () => {
    const pts = [point("d0", 100), point("d1", 110), point("d2", 500, { skip: true }), point("d3", 550), point("d4", 0), point("d5", 10)];
    const rs = portfolioDailyReturns(pts);
    expect(rs.map((r) => r.date)).toEqual(["d1", "d3", "d4"]);
    expect(rs[0].r).toBeCloseTo(0.1);
    expect(rs[1].r).toBeCloseTo(0.1);
  });
});

describe("benchmarkDailyReturns", () => {
  const spy: Benchmark = { id: "SPY", label: "S&P 500" };
  it("uses the close on or before each date and omits intervals before prices start", () => {
    const prices = {
      SPY: [
        { date: "2026-01-02", close: 100 },
        { date: "2026-01-04", close: 110 },
      ],
    };
    const rs = benchmarkDailyReturns(spy, prices, ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"]);
    expect(rs.map((r) => r.date)).toEqual(["2026-01-03", "2026-01-04"]);
    expect(rs[0].r).toBe(0);
    expect(rs[1].r).toBeCloseTo(0.1);
  });
  it("blends constituents by weight", () => {
    const blend: Benchmark = { id: "60/40", label: "60/40", blend: { SPY: 0.6, AGG: 0.4 } };
    const prices = {
      SPY: [
        { date: "2026-01-01", close: 100 },
        { date: "2026-01-02", close: 110 },
      ],
      AGG: [
        { date: "2026-01-01", close: 50 },
        { date: "2026-01-02", close: 50 },
      ],
    };
    const rs = benchmarkDailyReturns(blend, prices, ["2026-01-01", "2026-01-02"]);
    expect(rs).toHaveLength(1);
    expect(rs[0].r).toBeCloseTo(0.06);
  });
  it("returns nothing when a constituent has no prices", () => {
    const blend: Benchmark = { id: "60/40", label: "60/40", blend: { SPY: 0.6, AGG: 0.4 } };
    const prices = {
      SPY: [
        { date: "2026-01-01", close: 100 },
        { date: "2026-01-02", close: 110 },
      ],
    };
    expect(benchmarkDailyReturns(blend, prices, ["2026-01-01", "2026-01-02"])).toEqual([]);
  });
});

describe("dailyRiskFree", () => {
  it("charges each interval the rate for the trading days it spans", () => {
    const m = dailyRiskFree([{ date: "2026-01-01", annualRate: 0.0504 }], ["2025-12-31", "2026-01-01", "2026-01-05"]);
    expect(m.get("2025-12-31")).toBe(0);
    expect(m.get("2026-01-01")).toBeCloseTo(0.0002, 6);
    // Thu → Mon spans Fri and Mon.
    expect(m.get("2026-01-05")).toBeCloseTo(0.0004, 6);
  });
});

describe("riskStats", () => {
  it("annualises volatility as sample SD × √252", () => {
    const s = riskStats(dated(repeat([0.01, -0.01], 10)), noRf, 30);
    expect(s.volatility).toBeCloseTo(0.01 * Math.sqrt(20 / 19) * Math.sqrt(252));
  });

  it("computes Sharpe from mean excess return", () => {
    const s = riskStats(dated(repeat([0.02, 0], 10)), noRf, 30);
    expect(s.sharpe).toBeCloseTo(Math.sqrt(252) / Math.sqrt(20 / 19));
  });

  it("computes Sortino from returns below the risk-free rate only", () => {
    const s = riskStats(dated(repeat([0.02, -0.01], 10)), noRf, 30);
    const downside = Math.sqrt(0.00005) * Math.sqrt(252);
    expect(s.downsideDeviation).toBeCloseTo(downside);
    expect(s.sortino).toBeCloseTo((0.005 * 252) / downside);
  });

  it("subtracts the risk-free rate", () => {
    const rs = dated(repeat([0.02, 0], 10));
    const rf = new Map(rs.map((r) => [r.date, 0.001]));
    expect(riskStats(rs, rf, 30).sharpe).toBeCloseTo((0.009 * 252) / (0.01 * Math.sqrt(20 / 19) * Math.sqrt(252)));
  });

  it("finds the max drawdown of the growth path", () => {
    const s = riskStats(dated([0.1, -0.2, 0.125]), noRf, 3);
    expect(s.maxDrawdown).toBeCloseTo(-0.2);
  });

  it("measures beta and Jensen's alpha against SPY on matching days", () => {
    const spy = dated([
      0.01, -0.02, 0.015, 0.003, -0.007, 0.012, -0.01, 0.004, 0.008, -0.003, 0.006, -0.011, 0.009, 0.002, -0.004, 0.013, -0.006, 0.001, 0.007, -0.009,
    ]);
    const double = spy.map((x) => ({ date: x.date, r: 2 * x.r }));
    const s = riskStats(double, noRf, 30, spy);
    expect(s.beta).toBeCloseTo(2);
    expect(s.alpha).toBeCloseTo(0);
    const same = riskStats(spy, noRf, 30, spy);
    expect(same.beta).toBeCloseTo(1);
    expect(same.alpha).toBeCloseTo(0);
  });

  it("annualises the return only for periods of a year or more", () => {
    const rs = dated(repeat([0.001], 20));
    const total = 1.001 ** 20 - 1;
    expect(riskStats(rs, noRf, 100)).toMatchObject({ annualised: false });
    expect(riskStats(rs, noRf, 100).periodReturn).toBeCloseTo(total);
    const long = riskStats(rs, noRf, 730);
    expect(long.annualised).toBe(true);
    expect(long.periodReturn).toBeCloseTo((1 + total) ** (365 / 730) - 1);
  });

  it("returns nulls, never NaN, with too little history", () => {
    for (const rs of [[], dated([0.01]), dated(repeat([0.01, -0.01], 5))]) {
      const s = riskStats(rs, noRf, 10, rs);
      expect(s.volatility).toBeNull();
      expect(s.sharpe).toBeNull();
      expect(s.sortino).toBeNull();
      expect(s.beta).toBeNull();
      expect(s.alpha).toBeNull();
      expect(Number.isFinite(s.periodReturn)).toBe(true);
    }
  });

  it("returns null Sharpe and Sortino rather than Infinity when risk is zero", () => {
    const s = riskStats(dated(repeat([0.01], 20)), noRf, 30);
    expect(s.volatility).toBeCloseTo(0);
    expect(s.sharpe).toBeNull();
    expect(s.sortino).toBeNull();
    expect(s.maxDrawdown).toBe(0);
  });
});

describe("riskStats with sparse data", () => {
  it("returns no risk figures for weekly or monthly points", () => {
    const s = riskStats(dated(repeat([0.02, -0.01], 15)), noRf, 900, undefined, { sparse: true });
    expect(s.volatility).toBeNull();
    expect(s.sharpe).toBeNull();
    expect(Number.isFinite(s.periodReturn)).toBe(true);
  });
});

describe("benchmarkDailyReturns on long series", () => {
  it("stays fast over ten years of dates", () => {
    const dates: string[] = [];
    for (let d = new Date("2016-01-01T12:00:00Z"); dates.length < 2600; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCDay() % 6 !== 0) dates.push(d.toISOString().slice(0, 10));
    }
    const prices = { SPY: dates.map((date, i) => ({ date, close: 100 + i })), AGG: dates.map((date) => ({ date, close: 50 })) };
    const t = performance.now();
    const rs = benchmarkDailyReturns({ id: "60/40", label: "60/40", blend: { SPY: 0.6, AGG: 0.4 } }, prices, dates);
    dailyRiskFree(
      dates.map((date) => ({ date, annualRate: 0.04 })),
      dates,
    );
    expect(rs).toHaveLength(2599);
    expect(performance.now() - t).toBeLessThan(40);
  });
});
