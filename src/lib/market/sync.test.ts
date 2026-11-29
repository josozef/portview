import { describe, expect, it } from "vitest";

import { MARKET_HISTORY_START, syncMarketData } from "./sync";

/** Minimal stand-in for the Supabase query builder: every table already holds a row dated 2026-11-20. */
function fakeDb() {
  const upserts: { table: string; rows: unknown[] }[] = [];
  const db = {
    from(table: string) {
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        limit: async () => ({ data: [{ price_date: "2026-11-20", rate_date: "2026-11-20" }], error: null }),
        upsert: async (rows: unknown[]) => {
          upserts.push({ table, rows });
          return { error: null };
        },
      };
      return builder;
    },
  };
  return { db, upserts };
}

describe("syncMarketData", () => {
  it("refetches benchmark closes from the start of history every time (adjusted closes are rewritten by each dividend)", async () => {
    const { db, upserts } = fakeDb();
    const tiingoStarts: string[] = [];
    await syncMarketData(db as never, { tiingo: "t", fred: "f" }, {
      tiingo: async (_symbol, start) => {
        tiingoStarts.push(start);
        return [{ date: "2026-11-27", close: 100 }];
      },
      fred: async () => [],
    });
    expect(tiingoStarts).toEqual([MARKET_HISTORY_START, MARKET_HISTORY_START, MARKET_HISTORY_START]);
    expect(upserts.filter((u) => u.table === "benchmark_prices")).toHaveLength(3);
  });
});
