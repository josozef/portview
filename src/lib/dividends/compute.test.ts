import { describe, expect, it } from "vitest";

import type { HoldingRow } from "@/lib/holdings/rows";
import type { DividendEvent } from "@/lib/market/dividends";

import { buildDividendRows, parseDividendSort, sortDividendRows, yearTotals, type ReceivedDividend } from "./compute";

const TODAY = "2026-12-01";

function holding(p: Partial<HoldingRow>): HoldingRow {
  return {
    id: crypto.randomUUID(), accountId: "a1", accountName: "Fid", portfolio: "Safe", symbol: "KO", description: null,
    kind: "stock", units: 100, price: 50, marketValue: 5000, costBasis: 4000, unrealized: 1000, unrealizedPct: 0.25, weight: 0.1, ...p,
  };
}
const ev = (symbol: string, exDate: string, amountPerShare: number): DividendEvent => ({ symbol, exDate, amountPerShare });
const quarterly = (symbol: string, amount = 0.25) =>
  ["2025-12-15", "2026-03-15", "2026-06-15", "2026-09-15"].map((d) => ev(symbol, d, amount));

describe("buildDividendRows", () => {
  it("excludes options, futures, and bonds", () => {
    const rows = buildDividendRows(
      [holding({ kind: "option" }), holding({ kind: "future" }), holding({ kind: "bond" }), holding({ kind: "etf" })],
      [], [], TODAY,
    );
    expect(rows.map((r) => r.kind)).toEqual(["etf"]);
  });

  it("computes annual dividend, yield, yield on cost, and income from the last 365 days", () => {
    const [row] = buildDividendRows([holding({})], [...quarterly("KO"), ev("KO", "2025-11-30", 9)], [], TODAY);
    expect(row.annualPerShare).toBeCloseTo(1.0);
    expect(row.frequency).toBe("Quarterly");
    expect(row.estAnnualIncome).toBeCloseTo(100);
    expect(row.yield).toBeCloseTo(0.02);
    expect(row.yieldOnCost).toBeCloseTo(0.025);
  });

  it.each([
    [12, "Monthly"],
    [4, "Quarterly"],
    [2, "Semiannual"],
    [1, "Annual"],
    [3, "Irregular"],
  ] as const)("labels %i payments a year %s", (count, label) => {
    const events = Array.from({ length: count }, (_, i) => ev("KO", `2026-${String(i + 1).padStart(2, "0")}-10`, 0.1));
    expect(buildDividendRows([holding({})], events, [], TODAY)[0].frequency).toBe(label);
  });

  it("leaves dividend fields empty without history", () => {
    const [row] = buildDividendRows([holding({})], [], [], TODAY);
    expect(row).toMatchObject({ annualPerShare: null, frequency: null, yield: null, yieldOnCost: null, estAnnualIncome: null, received12m: 0 });
  });

  it("has no yield on cost without a cost basis", () => {
    expect(buildDividendRows([holding({ costBasis: null })], quarterly("KO"), [], TODAY)[0].yieldOnCost).toBeNull();
  });

  it("counts received dividends per account, not across accounts", () => {
    const received: ReceivedDividend[] = [
      { accountId: "a1", symbol: "KO", payDate: "2026-10-01", amount: 25 },
      { accountId: "a1", symbol: "KO", payDate: "2026-07-01", amount: 25 },
      { accountId: "a1", symbol: "KO", payDate: "2025-11-01", amount: 25 }, // older than 12 months
    ];
    const rows = buildDividendRows([holding({ accountId: "a1" }), holding({ accountId: "a2" })], quarterly("KO"), received, TODAY);
    expect(rows.map((r) => r.received12m)).toEqual([50, 0]);
  });
});

describe("sorting", () => {
  it("defaults to income", () => {
    expect(parseDividendSort(undefined)).toBe("income");
    expect(parseDividendSort("yoc")).toBe("yoc");
    expect(parseDividendSort("junk")).toBe("income");
  });

  it("sorts descending with missing values last", () => {
    const rows = buildDividendRows(
      [holding({ symbol: "NONE" }), holding({ symbol: "LOW", price: 100 }), holding({ symbol: "HIGH", price: 10 })],
      [...quarterly("LOW"), ...quarterly("HIGH")], [], TODAY,
    );
    expect(sortDividendRows(rows, "yield").map((r) => r.symbol)).toEqual(["HIGH", "LOW", "NONE"]);
  });
});

describe("yearTotals", () => {
  it("splits received and projected by calendar year", () => {
    const rows = buildDividendRows([holding({ units: 100 })], quarterly("KO"), [], TODAY);
    const received: ReceivedDividend[] = [
      { accountId: "a1", symbol: "KO", payDate: "2025-04-01", amount: 20 },
      { accountId: "a1", symbol: "FDRXX", payDate: "2025-12-31", amount: 5 },
      { accountId: "a1", symbol: "KO", payDate: "2026-06-01", amount: 25 },
      { accountId: "a1", symbol: "KO", payDate: "2026-12-01", amount: 25 },
    ];
    expect(yearTotals(rows, quarterly("KO"), received, TODAY)).toEqual({
      lastYear: { year: 2025, received: 25 },
      thisYear: { year: 2026, received: 50, projectedRest: 25 },
      nextYear: { year: 2027, projected: 100 },
    });
  });
});
