import { describe, expect, it } from "vitest";

import { exposure, lookThrough, perf, TOTAL } from "./fixtures";
import { buildInsightInput } from "./summary";

const DOLLARS = [TOTAL, 6172.89, 86419.53, 61728.94, 24690.59, 24691.58, 6173.89, 51234.57, 3456.79, 80000.01, 11111.17];

describe("buildInsightInput", () => {
  it("leaves out every dollar amount", () => {
    const json = JSON.stringify(buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: perf() }));
    for (const d of DOLLARS) expect(json).not.toContain(String(d));
  });

  it("lists holdings by weight, long and short, summing to long + short", () => {
    const input = buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: perf() });
    expect(input.holdings.map((h) => h.symbol)).toEqual(["SPY", "GLD", "QQQ", "TBF"]);
    expect(input.holdings.at(-1)?.side).toBe("short");
    const sum = input.holdings.reduce((s, h) => s + h.pct, 0);
    expect(sum).toBeCloseTo((86419.53 + 24691.58 + 6173.89) / TOTAL, 6);
  });

  it("derives the benchmark weight of each sector", () => {
    const input = buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: perf() });
    expect(input.sectors[0].benchmarkPct).toBeCloseTo(0.18, 9);
  });

  it("RF2: keeps null risk stats and adds no volatility or beta gaps", () => {
    const p = perf({ risk: [{ id: "portfolio", label: "Portfolio", stats: null }, { id: "SPY", label: "SPY", stats: null }] });
    const input = buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: p });
    expect(input.risk[0].stats).toBeNull();
    expect(input.gaps.some((g) => g.kind === "volatility" || g.kind === "beta")).toBe(false);
  });

  it("RF1: an empty portfolio has no holdings and no gaps", () => {
    const e = exposure({ totalValue: 0, cash: 0, cashPct: 0, long: [], short: [], longPct: 0, shortPct: 0 });
    const input = buildInsightInput({ exposure: e, lookThrough: lookThrough({ sectors: [], regions: [] }), perf: perf() });
    expect(input.holdings).toEqual([]);
    expect(input.gaps).toEqual([]);
  });
});

describe("manual accounts", () => {
  it("Final#1: never sends a manual account's name", () => {
    const e = exposure();
    e.long[0].items.push({ symbol: "Joe Chase 401k 1234", value: 1000.01, manual: true });
    const input = buildInsightInput({ exposure: e, lookThrough: lookThrough(), perf: perf() });
    expect(JSON.stringify(input)).not.toContain("Joe Chase");
    expect(input.holdings.some((h) => h.symbol === "Manual account 1")).toBe(true);
  });
});
