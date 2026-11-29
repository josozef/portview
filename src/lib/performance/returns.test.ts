import { describe, expect, it } from "vitest";

import { annualize, dailyReturn, linkReturns } from "./returns";
import type { DailyPoint } from "./series";

const pt = (date: string, value: number, flow = 0, extra: Partial<DailyPoint> = {}): DailyPoint => ({
  date, value, flow, lateFlow: 0, skip: false, estimated: false, incomplete: false, ...extra,
});

describe("dailyReturn", () => {
  it("is the simple return without flows", () => {
    expect(dailyReturn(100, 110, 0)).toBeCloseTo(0.1, 12);
  });
  it("weights a flow mid-day", () => {
    expect(dailyReturn(100, 160, 50)).toBeCloseTo(10 / 125, 12);
  });
  it("does not weight an end-of-day flow", () => {
    expect(dailyReturn(100, 1110, 1000, 1000)).toBeCloseTo(0.1, 12);
  });
  it("skips non-positive denominator", () => {
    expect(dailyReturn(0, 5000, 5000)).toBeNull();
    expect(dailyReturn(100, 0, -300)).toBeNull();
  });
});

describe("linkReturns", () => {
  it("chain-links daily returns", () => {
    const r = linkReturns([pt("d1", 100), pt("d2", 110), pt("d3", 99)]);
    expect(r.twr).toBeCloseTo(-0.01, 12);
    expect(r.dollarGain).toBeCloseTo(-1, 12);
  });
  it("removes flows from dollar gain and return", () => {
    const r = linkReturns([pt("d1", 100), pt("d2", 160, 50)]);
    expect(r.twr).toBeCloseTo(0.08, 12);
    expect(r.dollarGain).toBeCloseTo(10, 12);
  });
  it("ignores skipped points but keeps their value as the next base", () => {
    const r = linkReturns([pt("d1", 100), pt("d2", 103, 0, { skip: true }), pt("d3", 103)]);
    expect(r.twr).toBe(0);
  });
  it("propagates estimated and incomplete flags", () => {
    const r = linkReturns([pt("d1", 100, 0, { estimated: true }), pt("d2", 100, 0, { incomplete: true })]);
    expect(r).toMatchObject({ estimated: true, incomplete: true });
  });
  it("returns zero for fewer than two points", () => {
    expect(linkReturns([pt("d1", 100)])).toMatchObject({ twr: 0, dollarGain: 0 });
    expect(linkReturns([])).toMatchObject({ twr: 0, dollarGain: 0 });
  });
});

describe("annualize", () => {
  it("annualizes a two-year return", () => {
    expect(annualize(0.21, 730)).toBeCloseTo(0.1, 3);
  });
});
