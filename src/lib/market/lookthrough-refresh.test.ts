import { describe, expect, it } from "vitest";

import spy from "./fixtures/eodhd-spy.json";
import type { FundHolding } from "@/types/database";

import { refreshLookThrough, selectLookThroughTargets, styleUniverse, type LookThroughStore } from "./lookthrough-refresh";

const NOW = new Date("2026-12-06T10:30:00Z");

describe("selectLookThroughTargets", () => {
  it("picks look-through funds, unknown funds, SPY and stocks that are due", () => {
    const t = selectLookThroughTargets({
      positions: [
        { symbol: "QQQ", kind: "etf" },
        { symbol: "GLD", kind: "etf" },
        { symbol: "NEWFUND", kind: "mutual_fund" },
        { symbol: "NVDA", kind: "stock" },
        { symbol: "AAPL", kind: "stock" },
        { symbol: "SPY 270115C00700000", kind: "option" },
      ],
      lookThrough: new Map([
        ["QQQ", true],
        ["GLD", false],
      ]),
      fundStamps: new Map([["QQQ", "2026-12-05T10:30:00Z"]]),
      profileStamps: new Map([["AAPL", "2026-11-01T10:30:00Z"]]),
      now: NOW,
      limit: 100,
    });
    expect(t.funds.sort()).toEqual(["NEWFUND", "SPY"]);
    expect(t.stocks.sort()).toEqual(["AAPL", "NVDA"]);
  });
  it("respects the limit across funds and stocks", () => {
    const t = selectLookThroughTargets({
      positions: [{ symbol: "A", kind: "stock" }, { symbol: "B", kind: "stock" }],
      lookThrough: new Map(),
      fundStamps: new Map(),
      profileStamps: new Map(),
      now: NOW,
      limit: 2,
    });
    expect(t.funds.length + t.stocks.length).toBe(2);
    expect(t.funds).toEqual(["SPY"]);
  });
});

function memoryStore(holdings = new Map<string, FundHolding[]>()): LookThroughStore & { funds: Map<string, unknown>; profiles: Map<string, unknown> } {
  const funds = new Map<string, unknown>();
  const profiles = new Map<string, unknown>();
  return {
    funds,
    profiles,
    heldPositions: async () => [
      { symbol: "QQQ", kind: "etf" },
      { symbol: "NVDA", kind: "stock" },
    ],
    lookThroughFlags: async () => new Map([["QQQ", true]]),
    fundStamps: async () => new Map(),
    profileStamps: async () => new Map(),
    saveFund: async (symbol, row) => void funds.set(symbol, row),
    saveProfile: async (symbol, row) => void profiles.set(symbol, row),
    fundHoldings: async () => holdings,
  };
}

const h = (symbol: string, weight: number, region: FundHolding["region"] = "North America"): FundHolding => ({ symbol, name: null, sector: null, region, weight });

describe("styleUniverse", () => {
  it("takes all of SPY's US holdings, then each fund's US holdings until 95% is covered", () => {
    const holdings = new Map([
      ["SPY", [h("AAPL", 0.07), h("XOM", 0.01), h("SHEL", 0.01, "Europe")]],
      ["QQQ", [h("NVDA", 0.6), h("AAPL", 0.36), h("TINY", 0.04)]],
    ]);
    expect(styleUniverse(["QQQ", "SPY"], holdings)).toEqual(["AAPL", "XOM", "NVDA"]);
  });
});

describe("refreshLookThrough", () => {
  it("stores parsed funds and profiles, and stamps failures without stopping", async () => {
    const store = memoryStore();
    const fetcher = async (symbol: string) => {
      if (symbol === "QQQ") throw new Error("EODHD 404 for QQQ");
      if (symbol === "NVDA") return { General: { Name: "NVIDIA", Sector: "Technology", CountryISO: "US" }, Highlights: { MarketCapitalization: 3e12 } };
      return spy;
    };
    const result = await refreshLookThrough(store, "key", NOW, fetcher);
    expect(result).toEqual({ refreshed: 2, failed: 1 });
    expect(store.funds.get("SPY")).toMatchObject({ usable: true, last_error: null });
    expect(store.funds.get("QQQ")).toMatchObject({ last_error: "EODHD 404 for QQQ" });
    expect(store.profiles.get("NVDA")).toMatchObject({ sector: "Technology", region: "North America", market_cap: 3e12 });
  });

  it("treats an empty response as a failure so good data is kept", async () => {
    const store = memoryStore();
    const result = await refreshLookThrough(store, "key", NOW, async () => ({}));
    expect(result).toEqual({ refreshed: 0, failed: 3 });
    expect(store.funds.get("SPY")).toEqual({ symbol: "SPY", refreshed_at: expect.any(String), last_error: "EODHD empty response for SPY" });
    expect(store.profiles.get("NVDA")).toMatchObject({ last_error: "EODHD empty response for NVDA" });
  });

  it("stops starting new symbols once the deadline has passed", async () => {
    const store = memoryStore();
    let t = 0;
    const fetcher = async () => {
      t += 100;
      return spy;
    };
    const result = await refreshLookThrough(store, "key", NOW, fetcher, { deadline: 150, clock: () => t });
    expect(result).toEqual({ refreshed: 2, failed: 0 });
    expect(store.profiles.size).toBe(0);
  });

  it("also refreshes the style universe and stores valuation and growth", async () => {
    const store = memoryStore(new Map([["SPY", [h("XOM", 0.01)]]]));
    const fetcher = async (symbol: string) =>
      symbol === "XOM"
        ? { General: { Name: "Exxon", CountryISO: "US" }, Valuation: { ForwardPE: 12.85, PriceBookMRQ: 2.41 }, Highlights: { MarketCapitalization: 6.6e11, QuarterlyRevenueGrowthYOY: 0.326 } }
        : symbol === "NVDA"
          ? { General: { Name: "NVIDIA", CountryISO: "US" }, Highlights: { MarketCapitalization: 3e12 } }
          : spy;
    await refreshLookThrough(store, "key", NOW, fetcher);
    expect(store.profiles.get("XOM")).toMatchObject({ forward_pe: 12.85, price_book: 2.41, revenue_growth: 0.326, market_cap: 6.6e11 });
  });
});
