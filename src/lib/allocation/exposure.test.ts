import { describe, expect, it } from "vitest";

import { makeLookup } from "./classify";
import { buildExposure, exposureOf, treemapSlices, type ExposureInput } from "./exposure";

const lookup = makeLookup(
  [
    { symbol: "GLD", asset_class: "commodities", sub_class: "precious_metals", direction: 1, tags: [] },
    { symbol: "TBF", asset_class: "bonds", sub_class: null, direction: -1, tags: ["inverse"] },
    { symbol: "SPY", asset_class: "equities", sub_class: null, direction: 1, tags: [] },
    { symbol: "COPX", asset_class: "equities", sub_class: null, direction: 1, tags: ["commodity-linked"] },
  ],
  [],
);

const pos = (symbol: string, market_value: number | null, extra: Partial<ExposureInput> = {}): ExposureInput => ({
  symbol,
  kind: "etf",
  description: null,
  underlying_symbol: null,
  option_type: null,
  market_value,
  ...extra,
});

describe("exposureOf", () => {
  it("flips puts and inverse funds", () => {
    expect(exposureOf(-200, 1, "put")).toBe(200);
    expect(exposureOf(300, 1, "put")).toBe(-300);
    expect(exposureOf(1000, -1, null)).toBe(-1000);
    expect(exposureOf(500, 1, "call")).toBe(500);
  });
});

describe("buildExposure", () => {
  const inputs = [
    pos("GLD", 5000),
    pos("GLD 270115P00200000", 300, { kind: "option", underlying_symbol: "GLD", option_type: "put" }),
    pos("SPY", 4000),
    pos("TBF", 1000),
  ];
  const e = buildExposure(inputs, 1000, 11000, lookup);

  it("groups long exposure by class and sub-class", () => {
    expect(e.long.map((s) => [s.assetClass, s.subClass, s.value])).toEqual([
      ["equities", null, 4000],
      ["commodities", "precious_metals", 5000],
    ]);
    expect(e.long[0].pct).toBeCloseTo(4000 / 11000);
  });
  it("puts puts and inverse funds on the short side", () => {
    expect(e.short.map((s) => [s.assetClass, s.subClass, s.value])).toEqual([
      ["bonds", null, -1000],
      ["commodities", "precious_metals", -300],
    ]);
  });
  it("computes long, short, net and gross as shares of total value", () => {
    expect(e.longPct).toBeCloseTo(9000 / 11000);
    expect(e.shortPct).toBeCloseTo(-1300 / 11000);
    expect(e.netPct).toBeCloseTo(7700 / 11000);
    expect(e.grossPct).toBeCloseTo(10300 / 11000);
    expect(e.cash).toBe(1000);
    expect(e.cashPct).toBeCloseTo(1000 / 11000);
  });
  it("lists items largest first", () => {
    const withTwo = buildExposure([pos("GLD", 100), pos("IAU", 900, { classified: { assetClass: "commodities", subClass: "precious_metals", direction: 1, tags: [], auto: false } })], 0, 1000, lookup);
    expect(withTwo.long[0].items.map((i) => i.symbol)).toEqual(["IAU", "GLD"]);
  });
  it("tracks commodity-linked equities", () => {
    const m = buildExposure([pos("COPX", 2000), pos("SPY", 8000)], 0, 10000, lookup);
    expect(m.commodityLinked).toBe(2000);
    expect(m.commodityLinkedPct).toBeCloseTo(0.2);
  });
  it("counts unpriced positions as zero and does not list them", () => {
    const u = buildExposure([pos("NEWCO", null, { kind: "stock" }), pos("WEIRD", 50, { kind: "other" })], 0, 1000, lookup);
    expect(u.autoClassified).toEqual(["WEIRD"]);
    expect(u.unclassifiedValue).toBe(50);
    expect(u.unclassifiedPct).toBeCloseTo(0.05);
    expect(u.long.find((s) => s.assetClass === "equities")).toBeUndefined();
  });
  it("lists automatically classified symbols", () => {
    const a = buildExposure([pos("NVDA", 100, { kind: "stock" }), pos("XETF", 100)], 0, 200, lookup);
    expect(a.autoClassified).toEqual(["XETF"]);
  });
  it("returns zero percentages when total value is not positive", () => {
    const z = buildExposure([pos("SPY", 100)], 0, 0, lookup);
    expect([z.longPct, z.shortPct, z.netPct, z.grossPct, z.cashPct, z.long[0].pct]).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it("skips cash-equivalent positions, which account cash already includes", () => {
    const c = buildExposure([pos("SPAXX", 500, { kind: "cash_equivalent" })], 500, 500, lookup);
    expect(c.cash).toBe(500);
    expect(c.long).toEqual([]);
  });
  it("adds inputs classified as cash (the futures account) to cash", () => {
    const f = buildExposure(
      [pos("manual:abc", 3000, { kind: "other", label: "Futures", classified: { assetClass: "cash", subClass: null, direction: 1, tags: [], auto: false } })],
      1000,
      4000,
      lookup,
    );
    expect(f.cash).toBe(4000);
    expect(f.autoClassified).toEqual([]);
  });
  it("names manual accounts by label when they are unclassified", () => {
    const m = buildExposure(
      [pos("manual:abc", 3000, { kind: "other", label: "Crypto wallet", classified: { assetClass: "unclassified", subClass: null, direction: 1, tags: [], auto: true } })],
      0,
      3000,
      lookup,
    );
    expect(m.autoClassified).toEqual(["Crypto wallet"]);
    expect(m.long[0].items[0].symbol).toBe("Crypto wallet");
  });
});

describe("buildExposure items", () => {
  it("merges the same symbol held in two accounts", () => {
    const e = buildExposure([pos("GLD", 100), pos("GLD", 200)], 0, 300, lookup);
    expect(e.long[0].items.map(({ symbol, value }) => ({ symbol, value }))).toEqual([{ symbol: "GLD", value: 300 }]);
  });
});

describe("instrument facts on items", () => {
  const item = (inputs: ExposureInput[]) => {
    const e = buildExposure(inputs, 0, 10000, lookup);
    return [...e.long, ...e.short].flatMap((s) => s.items)[0];
  };
  it("a long inverse fund is held long and marked inverse, with its name", () => {
    expect(item([pos("TBF", 1000, { description: "ProShares Short 20+ Year Treasury", units: 50 })]).facts).toEqual({
      kind: "etf", held: "long", optionType: null, underlying: null, inverse: true, name: "ProShares Short 20+ Year Treasury", expiresOn: null,
    });
  });
  it("a bought put is held long; a sold put (negative units) is held short", () => {
    const opt = { kind: "option" as const, underlying_symbol: "gld ", option_type: "put" as const };
    expect(item([pos("GLD P", 300, { ...opt, units: 2 })]).facts).toMatchObject({ held: "long", optionType: "put", underlying: "GLD", name: null });
    expect(item([pos("GLD P", -300, { ...opt, units: -2 })]).facts).toMatchObject({ held: "short", optionType: "put" });
  });
});

describe("treemapSlices", () => {
  it("adds positive cash as a tile", () => {
    const e = buildExposure([pos("SPY", 900)], 100, 1000, lookup);
    const t = treemapSlices(e);
    expect(t.tiles.map((s) => s.assetClass)).toEqual(["equities", "cash"]);
    expect(t.negativeCash).toBeNull();
  });
  it("reports negative cash (margin) separately", () => {
    const e = buildExposure([pos("SPY", 1500)], -500, 1000, lookup);
    const t = treemapSlices(e);
    expect(t.tiles.map((s) => s.assetClass)).toEqual(["equities"]);
    expect(t.negativeCash).toMatchObject({ value: -500, pct: -0.5 });
  });
  it("lists manual accounts counted as cash in the cash tile", () => {
    const e = buildExposure(
      [pos("manual:f", 300, { kind: "other", label: "Futures", classified: { assetClass: "cash", subClass: null, direction: 1, tags: [], auto: false } })],
      700,
      1000,
      lookup,
    );
    expect(treemapSlices(e).tiles[0].items).toEqual([{ symbol: "Futures", value: 300 }]);
  });
});
