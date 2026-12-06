import { describe, expect, it } from "vitest";

import { marketMoves, recentMoves, type ActivityTrade } from "./activity";

const TODAY = "2026-12-06";
const t = (p: Partial<ActivityTrade>): ActivityTrade => ({
  date: "2026-12-03", symbol: "XLE", instrumentKind: "etf", action: "buy", units: 10, price: 100, optionType: null, underlying: null, ...p,
});
const run = (trades: ActivityTrade[], positions: { symbol: string; units: number; price: number | null }[]) =>
  recentMoves({ trades, positions, totalValue: 100_000, today: TODAY });

describe("recentMoves", () => {
  it("a new position is opened, with its size and move since the trade", () => {
    expect(run([t({})], [{ symbol: "XLE", units: 10, price: 105 }])).toEqual([
      { symbol: "XLE", action: "opened", side: "bought", when: "this week", sizePct: 0.01, moveSince: 0.05 },
    ]);
  });

  it("buying more of a held position is added; selling part is trimmed", () => {
    expect(run([t({ units: 5 })], [{ symbol: "XLE", units: 15, price: 100 }])[0].action).toBe("added");
    expect(run([t({ action: "sell", units: 5, date: "2026-11-25" })], [{ symbol: "XLE", units: 5, price: 100 }])[0]).toMatchObject({
      action: "trimmed", side: "sold", when: "last two weeks",
    });
  });

  it("a position sold out is closed, with no move since", () => {
    expect(run([t({ action: "sell" })], [])[0]).toMatchObject({ action: "closed", moveSince: null });
  });

  it("bought puts group per underlying and size by the contract multiplier", () => {
    const put = (symbol: string) => t({ symbol, instrumentKind: "option", optionType: "put", underlying: "KRE", units: 2, price: 1.5, date: "2026-11-15" });
    const moves = run([put("KRE 270115P50"), put("KRE 270618P45")], [
      { symbol: "KRE 270115P50", units: 2, price: 2 },
      { symbol: "KRE 270618P45", units: 2, price: 2 },
    ]);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ symbol: "KRE put", action: "opened", side: "bought", when: "this month", sizePct: 0.006 });
  });

  it("a sold option opens a short position", () => {
    const sold = t({ symbol: "XLP P", instrumentKind: "option", optionType: "put", underlying: "XLP", action: "sell", units: 1, price: 2 });
    expect(run([sold], [{ symbol: "XLP P", units: -1, price: 1 }])[0]).toMatchObject({ symbol: "XLP put", action: "opened", side: "sold" });
  });

  it("ignores trades older than 30 days and round trips inside the window", () => {
    expect(run([t({ date: "2026-10-01" })], [{ symbol: "XLE", units: 10, price: 100 }])).toEqual([]);
    expect(run([t({}), t({ action: "sell" })], [])).toEqual([]);
  });

  it("never carries a dollar amount", () => {
    const json = JSON.stringify(run([t({ units: 37, price: 123.45 })], [{ symbol: "XLE", units: 37, price: 130 }]));
    expect(json).not.toContain("4567");
    expect(json).not.toContain("123.45");
  });
});

describe("marketMoves", () => {
  it("returns one- and three-month moves, null when history is too short", () => {
    const prices = {
      SPY: [{ date: "2026-09-01", close: 100 }, { date: "2026-09-06", close: 100 }, { date: "2026-11-06", close: 110 }, { date: "2026-12-05", close: 121 }],
      QQQ: [{ date: "2026-11-20", close: 100 }, { date: "2026-12-05", close: 90 }],
    };
    expect(marketMoves(prices, TODAY)).toEqual([
      { symbol: "QQQ", oneMonth: null, threeMonths: null },
      { symbol: "SPY", oneMonth: 0.1, threeMonths: 0.21 },
    ]);
  });
});
