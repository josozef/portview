import { describe, expect, it } from "vitest";

import { exposure, lookThrough, perf, TOTAL } from "./fixtures";
import type { ExposureItem, InstrumentFacts } from "@/lib/allocation/exposure";
import type { ClassKey } from "@/lib/allocation/taxonomy";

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
    expect(input.holdings.at(-1)?.exposure).toBe("short");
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

describe("instrument facts", () => {
  const facts = (f: Partial<InstrumentFacts>): InstrumentFacts => ({ kind: "etf", held: "long", optionType: null, underlying: null, inverse: false, name: null, expiresOn: null, ...f });
  const read = (items: ExposureItem[], side: "long" | "short", assetClass: ClassKey = "equities") => {
    const slice = { assetClass, subClass: null, value: 0, pct: 0, items };
    const e = exposure({ long: side === "long" ? [slice] : [], short: side === "short" ? [slice] : [] });
    return buildInsightInput({ exposure: e, lookThrough: lookThrough(), perf: perf() }).holdings;
  };

  it("a long inverse Treasury fund is held long, short exposure, and gains if yields rise", () => {
    const [h] = read([{ symbol: "TBF", value: -5000.01, facts: facts({ inverse: true, name: "ProShares Short 20+ Year Treasury" }) }], "short", "bonds");
    expect(h).toMatchObject({ symbol: "TBF", instrument: "inverse fund", held: "long", exposure: "short", name: "ProShares Short 20+ Year Treasury" });
    expect(h.gainsIf).toContain("yields rise");
    expect(h.gainsIf).toContain("long position in an inverse fund");
  });

  it("bought puts are grouped per underlying and read as directional, not income", () => {
    const put = (symbol: string) => ({ symbol, value: -1000.01, facts: facts({ kind: "option", optionType: "put", underlying: "KRE" }) });
    const hs = read([put("KRE 270115P50"), put("KRE 270618P45")], "short");
    expect(hs).toHaveLength(1);
    expect(hs[0]).toMatchObject({ symbol: "KRE put", instrument: "put option", held: "long", exposure: "short" });
    expect(hs[0].gainsIf).toMatch(/^KRE falls/);
    expect(hs[0].gainsIf).toContain("not an income trade");
  });

  it("a sold put is held short, long exposure, and collects premium", () => {
    const [h] = read([{ symbol: "XLP 270115P70", value: 500.01, facts: facts({ kind: "option", optionType: "put", underlying: "XLP", held: "short" }) }], "long");
    expect(h).toMatchObject({ symbol: "XLP put", held: "short", exposure: "long" });
    expect(h.gainsIf).toContain("collects premium");
  });

  it("a plain long fund gains if it rises; a manual account gets no payoff line", () => {
    const hs = read([{ symbol: "SPY", value: 1000.01, facts: facts({}) }, { symbol: "My futures", value: 10.01, manual: true }], "long");
    expect(hs.find((h) => h.symbol === "SPY")?.gainsIf).toBe("SPY rises");
    const m = hs.find((h) => h.instrument === "manual account");
    expect(m?.gainsIf).toBeUndefined();
  });

  it("gives options their nearest months to expiry and passes recent moves through", () => {
    const put = (symbol: string, expiresOn: string) => ({ symbol, value: -1000.01, facts: facts({ kind: "option", optionType: "put", underlying: "KRE", expiresOn }) });
    const slice = { assetClass: "equities" as const, subClass: null, value: 0, pct: 0, items: [put("A", "2027-06-18"), put("B", "2027-01-15")] };
    const move = { symbol: "KRE put", action: "opened" as const, side: "bought" as const, when: "this week" as const, sizePct: 0.01, moveSince: 0.05 };
    const input = buildInsightInput({
      exposure: exposure({ long: [], short: [slice] }), lookThrough: lookThrough(), perf: perf(),
      activity: { moves: [move], market: [{ symbol: "SPY", oneMonth: 0.02, threeMonths: 0.05 }], today: "2026-12-06" },
    });
    expect(input.holdings[0].monthsToExpiry).toBe(1);
    expect(input.recentMoves).toEqual([move]);
    expect(input.market[0].symbol).toBe("SPY");
  });
});
