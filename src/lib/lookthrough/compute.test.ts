import { describe, expect, it } from "vitest";

import { buildLookThrough, type FundLite, type ProfileLite } from "./compute";

const qqq: FundLite = {
  symbol: "QQQ",
  usable: true,
  sector_weights: { Technology: 0.6, "Communication Services": 0.15, "Consumer Cyclicals": 0.2 },
  region_weights: { "North America": 0.97, Europe: 0.03 },
  size_weights: { large: 0.9, mid: 0.1, small: 0 },
  holdings: [
    { symbol: "NVDA", name: "NVIDIA Corp", sector: "Technology", region: "North America", weight: 0.09 },
    { symbol: "AAPL", name: "Apple Inc", sector: "Technology", region: "North America", weight: 0.08 },
  ],
  source_updated_at: "2026-12-05",
};
const spy: FundLite = {
  symbol: "SPY",
  usable: true,
  sector_weights: { Technology: 0.33, "Communication Services": 0.1, "Consumer Cyclicals": 0.1, Healthcare: 0.1 },
  region_weights: { "North America": 1 },
  size_weights: { large: 0.8, mid: 0.17, small: 0.03 },
  holdings: [],
  source_updated_at: "2026-12-05",
};
const nvda: ProfileLite = { symbol: "NVDA", name: "NVIDIA Corp", sector: "Technology", region: "North America", market_cap: 3e12 };

const funds = new Map([
  ["QQQ", qqq],
  ["SPY", spy],
]);
const profiles = new Map([["NVDA", nvda]]);

describe("buildLookThrough", () => {
  const lt = buildLookThrough(
    [
      { symbol: "QQQ", kind: "etf", value: 10000 },
      { symbol: "NVDA", kind: "stock", value: 2000 },
    ],
    funds,
    profiles,
    spy,
  );

  it("weights fund sectors by value and adds direct stocks", () => {
    expect(lt.equityTotal).toBe(12000);
    const tech = lt.sectors.find((s) => s.key === "Technology")!;
    expect(tech.value).toBeCloseTo(8000);
    expect(tech.pct).toBeCloseTo(8000 / 12000);
  });
  it("shows a fund's unaccounted share as Unclassified, last", () => {
    expect(lt.sectors.at(-1)!.key).toBe("Unclassified");
    expect(lt.sectors.at(-1)!.value).toBeCloseTo(500);
  });
  it("sorts sectors largest first", () => {
    expect(lt.sectors.map((s) => s.key)).toEqual(["Technology", "Consumer Cyclical", "Communication Services", "Unclassified"]);
  });
  it("compares sectors with the S&P 500", () => {
    const tech = lt.sectors.find((s) => s.key === "Technology")!;
    expect(tech.vsBenchmark).toBeCloseTo(8000 / 12000 - 0.33);
    expect(lt.sectors.at(-1)!.vsBenchmark).toBeNull();
  });
  it("splits regions and size", () => {
    expect(lt.regions[0]).toMatchObject({ key: "North America" });
    expect(lt.regions[0].value).toBeCloseTo(9700 + 2000);
    expect(lt.size.large).toBeCloseTo((9000 + 2000) / 12000);
    expect(lt.size.mid).toBeCloseTo(1000 / 12000);
  });
  it("merges a fund holding with the same stock held directly", () => {
    expect(lt.top[0]).toMatchObject({ symbol: "NVDA", name: "NVIDIA Corp", via: ["direct", "QQQ"] });
    expect(lt.top[0].value).toBeCloseTo(2900);
    expect(lt.top[1]).toMatchObject({ symbol: "AAPL", via: ["QQQ"] });
    expect(lt.top[1].value).toBeCloseTo(800);
  });
  it("reports full coverage when every position has data", () => {
    expect(lt.coverage).toBe(1);
    expect(lt.benchmarkAvailable).toBe(true);
  });
});

describe("buildLookThrough gaps", () => {
  it("counts a fund without data as Unclassified and lowers coverage", () => {
    const lt = buildLookThrough(
      [
        { symbol: "QQQ", kind: "etf", value: 9000 },
        { symbol: "MYSTERY", kind: "etf", value: 1000 },
      ],
      funds,
      profiles,
      spy,
    );
    expect(lt.coverage).toBeCloseTo(0.9);
    expect(lt.sectors.find((s) => s.key === "Unclassified")!.value).toBeCloseTo(1000 + 450);
    expect(lt.size.unclassified).toBeCloseTo(0.1);
  });
  it("treats an unusable fund like a missing one", () => {
    const lt = buildLookThrough(
      [{ symbol: "FTGC", kind: "etf", value: 100 }],
      new Map([["FTGC", { ...qqq, symbol: "FTGC", usable: false }]]),
      profiles,
      null,
    );
    expect(lt.coverage).toBe(0);
    expect(lt.sectors).toEqual([{ key: "Unclassified", value: 100, pct: 1, vsBenchmark: null }]);
  });
  it("leaves vs-S&P empty without benchmark data", () => {
    const lt = buildLookThrough([{ symbol: "NVDA", kind: "stock", value: 100 }], funds, profiles, null);
    expect(lt.benchmarkAvailable).toBe(false);
    expect(lt.sectors[0].vsBenchmark).toBeNull();
  });
  it("is empty without equity positions", () => {
    const lt = buildLookThrough([], funds, profiles, spy);
    expect(lt).toMatchObject({ equityTotal: 0, coverage: 0, sectors: [], regions: [], top: [] });
    expect(lt.size).toEqual({ large: 0, mid: 0, small: 0, unclassified: 0 });
  });
  it("sizes stocks by market cap", () => {
    const lt = buildLookThrough(
      [
        { symbol: "MID", kind: "stock", value: 100 },
        { symbol: "TINY", kind: "stock", value: 100 },
      ],
      new Map(),
      new Map([
        ["MID", { symbol: "MID", name: null, sector: "Industrials", region: "Europe", market_cap: 5e9 }],
        ["TINY", { symbol: "TINY", name: null, sector: null, region: null, market_cap: 1e8 }],
      ]),
      null,
    );
    expect(lt.size).toMatchObject({ mid: 0.5, small: 0.5 });
    expect(lt.sectors.map((s) => s.key)).toEqual(["Industrials", "Unclassified"]);
  });
});

describe("buildLookThrough profile rows without data", () => {
  it("counts a stock whose profile only ever failed as not covered", () => {
    const empty: ProfileLite = { symbol: "XYZ", name: null, sector: null, region: null, market_cap: null };
    const lt = buildLookThrough([{ symbol: "XYZ", kind: "stock", value: 100 }], new Map(), new Map([["XYZ", empty]]), null);
    expect(lt.coverage).toBe(0);
    expect(lt.sectors).toEqual([{ key: "Unclassified", value: 100, pct: 1, vsBenchmark: null }]);
  });
});

describe("buildLookThrough sector names", () => {
  it("merges stock-style and fund-style names for the same sector, and compares with SPY under the same name", () => {
    const fund: FundLite = {
      symbol: "QQQ",
      usable: true,
      sector_weights: { "Consumer Cyclicals": 1 },
      region_weights: { "North America": 1 },
      size_weights: { large: 1 },
      holdings: [],
      source_updated_at: "2026-12-01",
    };
    const spy: FundLite = { ...fund, symbol: "SPY", sector_weights: { "Consumer Cyclicals": 0.1 } };
    const amzn: ProfileLite = { symbol: "AMZN", name: "Amazon", sector: "Consumer Cyclical", region: "North America", market_cap: 2e12 };
    const lt = buildLookThrough(
      [
        { symbol: "QQQ", kind: "etf", value: 100 },
        { symbol: "AMZN", kind: "stock", value: 100 },
      ],
      new Map([["QQQ", fund]]),
      new Map([["AMZN", amzn]]),
      spy,
    );
    expect(lt.sectors).toHaveLength(1);
    expect(lt.sectors[0]).toMatchObject({ key: "Consumer Cyclical", pct: 1 });
    expect(lt.sectors[0].vsBenchmark).toBeCloseTo(0.9);
  });
});

describe("style grid", () => {
  const styles: Record<string, { size: "large" | "mid" | "small"; style: "value" | "blend" | "growth" }> = {
    NVDA: { size: "large", style: "growth" },
    AAPL: { size: "large", style: "blend" },
  };
  const styleOf = (s: string) => styles[s] ?? { size: null, style: null };

  it("splits each fund size row by its holdings' styles and adds direct stocks", () => {
    const lt = buildLookThrough(
      [
        { symbol: "QQQ", kind: "etf", value: 10000 },
        { symbol: "NVDA", kind: "stock", value: 2000 },
      ],
      funds,
      profiles,
      spy,
      styleOf,
    );
    // QQQ large row 9,000: NVDA 0.09 growth vs AAPL 0.08 blend. Mid row 1,000 has no styled holdings.
    expect(lt.style!.large.growth).toBeCloseTo((9000 * (9 / 17) + 2000) / 12000, 10);
    expect(lt.style!.large.blend).toBeCloseTo((9000 * (8 / 17)) / 12000, 10);
    expect(lt.style!.mid.unclassified).toBeCloseTo(1000 / 12000, 10);
    expect(lt.style!.small.value).toBe(0);
  });

  it("is null when nothing has style data", () => {
    const lt = buildLookThrough([{ symbol: "QQQ", kind: "etf", value: 100 }], funds, profiles, spy);
    expect(lt.style).toBeNull();
  });
});
