import { describe, expect, it } from "vitest";

import type { Tables } from "@/types/database";

import { buildHoldingRows } from "./rows";

function pos(p: Partial<Tables<"positions">>): Tables<"positions"> {
  return {
    id: crypto.randomUUID(), account_id: "a1", symbol: "X", description: null, kind: "stock", units: 1, price: 1,
    multiplier: 1, market_value: 1, cost_basis_total: null, currency: "USD", as_of: "", underlying_symbol: null,
    option_type: null, strike: null, expiration_date: null, raw: null, ...p,
  };
}
const accounts = [
  { id: "a1", display_name: "Schwab", include_in_totals: true, archived_at: null, group_name: "Risky" },
  { id: "a2", display_name: "Excluded", include_in_totals: false, archived_at: null, group_name: null },
  { id: "a3", display_name: "Old", include_in_totals: true, archived_at: "2026-01-01", group_name: null },
];

describe("buildHoldingRows", () => {
  const longCall = pos({
    symbol: "QQQ C700", kind: "option", units: 5, price: 2.3631, multiplier: 100, market_value: 1181.55, cost_basis_total: 932.55,
    underlying_symbol: "QQQ", option_type: "call", strike: 700, expiration_date: "2026-12-18",
  });
  const shortPut = pos({
    symbol: "WFC P75", kind: "option", units: -3, price: 3.795, multiplier: 100, market_value: -1138.5, cost_basis_total: -895.53,
    underlying_symbol: "WFC", option_type: "put", strike: 75, expiration_date: "2027-06-17",
  });

  it("computes unrealized gain for a long call", () => {
    const [row] = buildHoldingRows([longCall], accounts, 10_000, "2026-11-29");
    expect(row.unrealized).toBeCloseTo(249.0, 2);
    expect(row.unrealizedPct).toBeCloseTo(0.267, 3);
    expect(row.option).toEqual({ underlying: "QQQ", type: "call", strike: 700, expiration: "2026-12-18", dte: 19 });
    expect(row.weight).toBeCloseTo(0.118155, 5);
    expect(row.accountName).toBe("Schwab");
    expect(row.portfolio).toBe("Risky");
  });

  it("computes unrealized loss for a short put", () => {
    const [row] = buildHoldingRows([shortPut], accounts, 10_000, "2026-11-29");
    expect(row.unrealized).toBeCloseTo(-242.97, 2);
    expect(row.unrealizedPct).toBeCloseTo(-0.2713, 3);
  });

  it("returns null unrealized without cost basis", () => {
    const [row] = buildHoldingRows([pos({ cost_basis_total: null, market_value: 100 })], accounts, 1000, "2026-11-29");
    expect(row.unrealized).toBeNull();
    expect(row.unrealizedPct).toBeNull();
  });

  it("omits cash equivalents and excluded or archived accounts", () => {
    const rows = buildHoldingRows(
      [pos({ kind: "cash_equivalent" }), pos({ account_id: "a2" }), pos({ account_id: "a3" }), pos({ symbol: "KEEP" })],
      accounts,
      1000,
      "2026-11-29",
    );
    expect(rows.map((r) => r.symbol)).toEqual(["KEEP"]);
  });
});
