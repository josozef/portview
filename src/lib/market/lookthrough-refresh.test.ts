import { describe, expect, it } from "vitest";

import spy from "./fixtures/eodhd-spy.json";
import { refreshLookThrough, selectLookThroughTargets, type LookThroughStore } from "./lookthrough-refresh";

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

function memoryStore(): LookThroughStore & { funds: Map<string, unknown>; profiles: Map<string, unknown> } {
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
  };
}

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
});
