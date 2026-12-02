import { describe, expect, it } from "vitest";

import { parsePortfolioId, parsePortfolioName, portfolioTabs } from "./portfolios";

describe("parsePortfolioName", () => {
  it("trims and accepts 1–50 characters", () => {
    expect(parsePortfolioName("  Safe ")).toEqual({ ok: true, value: "Safe" });
    expect(parsePortfolioName("x".repeat(50))).toEqual({ ok: true, value: "x".repeat(50) });
  });

  it("rejects blank and over-long names", () => {
    expect(parsePortfolioName("   ").ok).toBe(false);
    expect(parsePortfolioName("x".repeat(51)).ok).toBe(false);
  });
});

describe("parsePortfolioId", () => {
  const id = "0b6f4c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b";
  it("maps blank to null (no portfolio)", () => expect(parsePortfolioId("")).toEqual({ ok: true, value: null }));
  it("accepts a UUID", () => expect(parsePortfolioId(id)).toEqual({ ok: true, value: id }));
  it("rejects anything else", () => expect(parsePortfolioId("Safe").ok).toBe(false));
});

describe("portfolioTabs", () => {
  const portfolios = [
    { id: "p2", name: "Safe" },
    { id: "p1", name: "Risky" },
    { id: "p3", name: "Empty" },
  ];
  const accounts = [{ portfolio_id: "p1" }, { portfolio_id: "p2" }, { portfolio_id: "p2" }, { portfolio_id: null }];

  it("lists portfolios that have accounts, by name", () => {
    expect(portfolioTabs(portfolios, accounts)).toEqual([
      { id: "p1", name: "Risky" },
      { id: "p2", name: "Safe" },
    ]);
  });
});
