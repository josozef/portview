import { describe, expect, it } from "vitest";

import { addDays } from "@/lib/dates";

import type { HoldingRow } from "@/lib/holdings/rows";
import type { DividendEvent } from "@/lib/market/dividends";

import { buildDividendRows, parseDividendSort, sortDividendRows, yearTotals, type ReceivedDividend } from "./compute";

const TODAY = "2026-12-01";

function holding(p: Partial<HoldingRow>): HoldingRow {
  return {
    id: crypto.randomUUID(), accountId: "a1", accountName: "Fid", accountMask: "Account", symbol: "KO", description: null,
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
    [30, "Monthly"],
    [91, "Quarterly"],
    [182, "Semiannual"],
  ] as const)("labels payments %i days apart %s", (gap, label) => {
    const events = [0, 1, 2, 3].map((i) => ev("KO", addDays("2026-11-20", -gap * i), 0.1));
    expect(buildDividendRows([holding({})], events, [], TODAY)[0].frequency).toBe(label);
  });

  it("labels a single payment in the lookback Annual", () => {
    expect(buildDividendRows([holding({})], [ev("KO", "2026-05-01", 1)], [], TODAY)[0].frequency).toBe("Annual");
  });

  it("annualizes the last four quarterly payments even when only three fall in the past 365 days", () => {
    // Last year's Q4 went ex 2025-11-28; this year's (2026-11-27) isn't loaded yet.
    const events = ["2025-11-28", "2026-02-27", "2026-05-29", "2026-08-28"].map((d) => ev("KO", d, 0.25));
    const [row] = buildDividendRows([holding({})], events, [], TODAY);
    expect(row.annualPerShare).toBeCloseTo(1.0);
    expect(row.frequency).toBe("Quarterly");
  });

  it("counts only four quarterly payments when five fall in the past 365 days", () => {
    const events = ["2025-12-02", "2026-03-02", "2026-06-01", "2026-09-01", "2026-12-01"].map((d) => ev("KO", d, 0.25));
    expect(buildDividendRows([holding({})], events, [], TODAY)[0].annualPerShare).toBeCloseTo(1.0);
  });

  it("treats a payer whose last dividend is over a year old as no longer paying", () => {
    const events = ["2025-02-01", "2025-05-01", "2025-08-01", "2025-10-15"].map((d) => ev("KO", d, 0.25));
    expect(buildDividendRows([holding({})], events, [], TODAY)[0].annualPerShare).toBeNull();
  });

  it("ignores ex-dates after today", () => {
    expect(buildDividendRows([holding({})], [ev("KO", "2026-12-10", 1)], [], TODAY)[0].annualPerShare).toBeNull();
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
