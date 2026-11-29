import { describe, expect, it } from "vitest";

import { allocate, bucketFor } from "./buckets";

describe("bucketFor", () => {
  it("classifies a bond ETF as bonds", () => {
    expect(bucketFor({ kind: "etf", description: "ISHARES CORE US AGGREGATE BOND" })).toBe("bonds");
  });
  it("classifies a stock fund as equities", () => {
    expect(bucketFor({ kind: "etf", description: "VANGUARD TOTAL STOCK" })).toBe("equities");
  });
  it("classifies bonds, options, futures and cash equivalents", () => {
    expect(bucketFor({ kind: "bond", description: null })).toBe("bonds");
    expect(bucketFor({ kind: "option", description: "SPY CALL" })).toBe("options");
    expect(bucketFor({ kind: "future", description: null })).toBe("futures");
    expect(bucketFor({ kind: "cash_equivalent", description: "FIDELITY MONEY MARKET" })).toBe("cash");
    expect(bucketFor({ kind: "stock", description: "ENERGY INCOME PARTNERS" })).toBe("equities");
  });
});

describe("allocate", () => {
  it("negative options bucket", () => {
    const rows = allocate(
      [
        { kind: "etf", description: "VANGUARD TOTAL STOCK", market_value: 9000 },
        { kind: "option", description: "SPY PUT", market_value: -400 },
      ],
      new Map([["a", 1400]]),
      10000,
    );
    const options = rows.find((r) => r.bucket === "options");
    expect(options?.pct).toBeCloseTo(-0.04);
    expect(rows.reduce((s, r) => s + r.pct, 0)).toBeCloseTo(1);
  });

  it("does not double count cash equivalents already inside account cash", () => {
    const rows = allocate(
      [
        { kind: "stock", description: "AAPL", market_value: 500 },
        { kind: "cash_equivalent", description: "SPAXX", market_value: 500 },
      ],
      new Map([["a", 500]]),
      1000,
    );
    expect(rows.find((r) => r.bucket === "cash")?.value).toBe(500);
    expect(rows.reduce((s, r) => s + r.value, 0)).toBe(1000);
  });
});
