import { describe, expect, it } from "vitest";

import { manualPosition, parseManualAccount, parseManualValue, valueEntryError } from "./inputs";

const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
};

describe("parseManualAccount", () => {
  it("reads a futures account mirroring a brokerage", () => {
    expect(parseManualAccount(form({ display_name: " Schwab Futures ", account_type: "futures", portfolio_id: "0b6f4c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b", linked_account_id: "b1" }))).toEqual({
      ok: true,
      value: { display_name: "Schwab Futures", account_type: "futures", portfolio_id: "0b6f4c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b", linked_account_id: "b1" },
    });
  });
  it("rejects a missing name and an unknown type", () => {
    expect(parseManualAccount(form({ display_name: "", account_type: "futures" })).ok).toBe(false);
    expect(parseManualAccount(form({ display_name: "X", account_type: "crypto" })).ok).toBe(false);
  });
  it("treats blank optional fields as absent", () => {
    expect(parseManualAccount(form({ display_name: "X", account_type: "other", portfolio_id: " ", linked_account_id: "" }))).toEqual({
      ok: true,
      value: { display_name: "X", account_type: "other" },
    });
  });
  it("rejects a portfolio that isn't an id", () => {
    expect(parseManualAccount(form({ display_name: "X", account_type: "other", portfolio_id: "Risky" })).ok).toBe(false);
  });
});

describe("parseManualValue", () => {
  it("reads a value with optional cash, allowing commas and $", () => {
    expect(parseManualValue(form({ as_of_date: "2026-11-27", total_value: "$12,345.60", cash_value: "" }), "2026-11-29")).toEqual({
      ok: true,
      value: { as_of_date: "2026-11-27", total_value: 12345.6 },
    });
    expect(parseManualValue(form({ as_of_date: "2026-11-27", total_value: "-50", cash_value: "100" }), "2026-11-29")).toEqual({
      ok: true,
      value: { as_of_date: "2026-11-27", total_value: -50, cash_value: 100 },
    });
  });
  it("rejects future dates, bad dates and non-numbers", () => {
    expect(parseManualValue(form({ as_of_date: "2026-11-30", total_value: "1" }), "2026-11-29").ok).toBe(false);
    expect(parseManualValue(form({ as_of_date: "2026-02-30", total_value: "1" }), "2026-11-29").ok).toBe(false);
    expect(parseManualValue(form({ as_of_date: "2026-11-27", total_value: "abc" }), "2026-11-29").ok).toBe(false);
    expect(parseManualValue(form({ as_of_date: "2026-11-27", total_value: "" }), "2026-11-29").ok).toBe(false);
  });
});

describe("manualPosition", () => {
  it("computes market value as units × price × multiplier", () => {
    const p = manualPosition({ symbol: "/MES", kind: "future", units: -2, price: 6000, multiplier: 5 });
    expect(p.marketValue).toBe(-60000);
    expect(p.symbol).toBe("/MES");
    expect(p.currency).toBe("USD");
  });
  it("leaves market value empty without a price", () => {
    expect(manualPosition({ symbol: "X", kind: "other", units: 1, price: null, multiplier: 1 }).marketValue).toBeNull();
  });
});

describe("valueEntryError", () => {
  it("lets manual accounts take any date", () => {
    expect(valueEntryError({ source: "manual", firstSyncDate: null, asOfDate: "2026-11-27" })).toBeNull();
  });
  it("lets a synced account take a starting value only before its first sync", () => {
    expect(valueEntryError({ source: "snaptrade", firstSyncDate: "2026-11-27", asOfDate: "2025-12-31" })).toBeNull();
    expect(valueEntryError({ source: "snaptrade", firstSyncDate: "2026-11-27", asOfDate: "2026-11-27" })).toMatch(/before/);
    expect(valueEntryError({ source: "snaptrade", firstSyncDate: null, asOfDate: "2025-12-31" })).toMatch(/sync/);
  });
});
