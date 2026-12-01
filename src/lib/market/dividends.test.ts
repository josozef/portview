import { describe, expect, it } from "vitest";

import { DIVIDEND_REFRESH_LIMIT, refreshStamp, selectStaleSymbols, tiingoSymbol, toDividendEvents } from "./dividends";

describe("tiingoSymbol", () => {
  it("uses dashes for share classes", () => expect(tiingoSymbol("BRK.B")).toBe("brk-b"));
  it("lowercases plain tickers", () => expect(tiingoSymbol("AAPL")).toBe("aapl"));
});

describe("toDividendEvents", () => {
  it("keeps only dividend days and adjusts older amounts for later splits", () => {
    const rows = [
      { date: "2025-03-01T00:00:00.000Z", divCash: 1.0, splitFactor: 1 },
      { date: "2025-06-01T00:00:00.000Z", divCash: 0, splitFactor: 2 },
      { date: "2025-09-01T00:00:00.000Z", divCash: 0.5, splitFactor: 1 },
    ];
    expect(toDividendEvents("XYZ", rows)).toEqual([
      { symbol: "XYZ", exDate: "2025-03-01", amountPerShare: 0.5 },
      { symbol: "XYZ", exDate: "2025-09-01", amountPerShare: 0.5 },
    ]);
  });

  it("applies a split on the ex-date itself to earlier events only", () => {
    const rows = [
      { date: "2025-03-01", divCash: 0.4, splitFactor: 1 },
      { date: "2025-06-01", divCash: 0.1, splitFactor: 4 },
    ];
    expect(toDividendEvents("XYZ", rows).map((e) => e.amountPerShare)).toEqual([0.1, 0.1]);
  });
});

describe("selectStaleSymbols", () => {
  const now = new Date("2026-12-01T10:00:00Z");

  it("skips symbols refreshed within 7 days and orders never-refreshed first, then oldest", () => {
    const refreshed = new Map<string, string | null>([
      ["AAA", "2026-11-28T00:00:00Z"], // fresh
      ["BBB", "2026-11-01T00:00:00Z"],
      ["CCC", "2026-10-01T00:00:00Z"],
      ["DDD", null],
    ]);
    expect(selectStaleSymbols(["AAA", "BBB", "CCC", "DDD", "EEE"], refreshed, now, 10)).toEqual(["DDD", "EEE", "CCC", "BBB"]);
  });

  it("de-duplicates and stops at the limit", () => {
    const held = Array.from({ length: 60 }, (_, i) => `S${i}`);
    const picked = selectStaleSymbols([...held, ...held], new Map(), now, DIVIDEND_REFRESH_LIMIT);
    expect(picked).toHaveLength(40);
    expect(new Set(picked).size).toBe(40);
  });
});

describe("refreshStamp", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  it("stamps a successful refresh with now", () => expect(refreshStamp(now, false)).toBe("2026-12-01T10:00:00.000Z"));
  it("stamps a failed refresh so it is due again the next night", () => {
    const stamp = refreshStamp(now, true);
    expect(selectStaleSymbols(["X"], new Map([["X", stamp]]), new Date("2026-12-02T10:00:00Z"), 40)).toEqual(["X"]);
    expect(selectStaleSymbols(["X"], new Map([["X", stamp]]), now, 40)).toEqual([]);
  });
});
