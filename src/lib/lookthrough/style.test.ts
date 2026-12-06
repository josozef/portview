import { describe, expect, it } from "vitest";

import { buildStyleModel, type StyleInputs } from "./style";

const stock = (pe: number, pb: number, ps: number, dy: number, rev: number, eps: number): StyleInputs => ({
  trailing_pe: pe,
  forward_pe: pe,
  price_book: pb,
  price_sales: ps,
  dividend_yield: dy,
  revenue_growth: rev,
  earnings_growth: eps,
});

// A spread from cheap and slow to expensive and fast.
const reference = Array.from({ length: 60 }, (_, i) => stock(8 + i, 1 + i * 0.3, 0.5 + i * 0.2, 0.05 - i * 0.0008, -0.05 + i * 0.01, -0.1 + i * 0.015));

describe("buildStyleModel", () => {
  const model = buildStyleModel(reference)!;

  it("puts cheap, slow-growing stocks in value and expensive, fast ones in growth", () => {
    expect(model.classify(stock(10, 1.2, 0.8, 0.045, 0.0, 0.0))).toBe("value"); // XOM-like
    expect(model.classify(stock(60, 15, 11, 0.003, 0.5, 0.6))).toBe("growth");
    expect(model.classify(stock(38, 10, 6.5, 0.026, 0.25, 0.34))).toBe("blend");
  });

  it("splits the reference universe into thirds", () => {
    const counts = { value: 0, blend: 0, growth: 0 };
    for (const s of reference) counts[model.classify(s)!]++;
    expect(counts.value).toBe(20);
    expect(counts.growth).toBe(20);
  });

  it("needs two value factors and one growth factor", () => {
    expect(model.classify({ ...stock(10, 1, 1, 0.04, 0.1, 0.1), price_book: null, price_sales: null, dividend_yield: null })).toBeNull();
    expect(model.classify({ ...stock(10, 1, 1, 0.04, 0.1, 0.1), revenue_growth: null, earnings_growth: null })).toBeNull();
  });

  it("ignores negative P/E (losses) rather than calling them cheap", () => {
    const loss = { ...stock(-20, 15, 11, 0, 0.5, 0.6) };
    expect(model.classify(loss)).toBe("growth");
  });

  it("is null without enough reference data", () => {
    expect(buildStyleModel(reference.slice(0, 10))).toBeNull();
  });
});
