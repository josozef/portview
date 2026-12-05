import { describe, expect, it } from "vitest";

import { classify, classKeyFor, makeLookup, manualAccountClass, type ClassRule } from "./classify";

const rule = (symbol: string, r: Partial<ClassRule> & Pick<ClassRule, "asset_class">) => ({
  symbol,
  sub_class: null,
  direction: 1 as const,
  tags: [],
  ...r,
});

const shared = [
  rule("GLD", { asset_class: "commodities", sub_class: "precious_metals" }),
  rule("TBF", { asset_class: "bonds", direction: -1 }),
  rule("/GC", { asset_class: "commodities", sub_class: "precious_metals" }),
];

describe("classKeyFor", () => {
  it("uses an option's underlying", () => {
    expect(classKeyFor({ symbol: "SPY 261219P00500000", kind: "option", underlying_symbol: "SPY" })).toBe("SPY");
  });
  it("falls back to an option's own symbol without an underlying", () => {
    expect(classKeyFor({ symbol: "XYZ", kind: "option", underlying_symbol: null })).toBe("XYZ");
  });
  it("reduces a futures contract to its root", () => {
    expect(classKeyFor({ symbol: "/GCZ26", kind: "future", underlying_symbol: null })).toBe("/GC");
    expect(classKeyFor({ symbol: "/CLF7", kind: "future", underlying_symbol: null })).toBe("/CL");
    expect(classKeyFor({ symbol: "ESH27", kind: "future", underlying_symbol: null })).toBe("/ES");
  });
  it("trims and upper-cases", () => {
    expect(classKeyFor({ symbol: " gld ", kind: "stock", underlying_symbol: null })).toBe("GLD");
  });
});

describe("classify", () => {
  const lookup = makeLookup(shared, []);
  const base = { description: null, underlying_symbol: null };

  it("uses a shared rule", () => {
    expect(classify({ ...base, symbol: "GLD", kind: "etf" }, lookup)).toMatchObject({
      assetClass: "commodities",
      subClass: "precious_metals",
      direction: 1,
      auto: false,
    });
  });
  it("classifies an option by its underlying", () => {
    expect(classify({ ...base, symbol: "GLD 270115C00200000", kind: "option", underlying_symbol: "GLD" }, lookup)).toMatchObject({
      assetClass: "commodities",
      subClass: "precious_metals",
    });
  });
  it("classifies a futures contract by its root", () => {
    expect(classify({ ...base, symbol: "/GCG27", kind: "future" }, lookup).subClass).toBe("precious_metals");
  });
  it("carries an inverse fund's direction", () => {
    expect(classify({ ...base, symbol: "TBF", kind: "etf" }, lookup).direction).toBe(-1);
  });
  it("lets a user rule win over the shared one", () => {
    const withUser = makeLookup(shared, [rule("gld", { asset_class: "other" })]);
    expect(classify({ ...base, symbol: "GLD", kind: "etf" }, withUser)).toMatchObject({ assetClass: "other", auto: false });
  });
  it("falls back by kind and marks it automatic", () => {
    expect(classify({ ...base, symbol: "NVDA", kind: "stock" }, lookup)).toMatchObject({ assetClass: "equities", auto: false });
    expect(classify({ ...base, symbol: "XBND", kind: "etf", description: "ISHARES TREASURY BOND ETF" }, lookup)).toMatchObject({
      assetClass: "bonds",
      auto: true,
    });
    expect(classify({ ...base, symbol: "XEQ", kind: "mutual_fund", description: "TOTAL STOCK" }, lookup).assetClass).toBe("equities");
    expect(classify({ ...base, symbol: "T 4 2030", kind: "bond" }, lookup).assetClass).toBe("bonds");
    expect(classify({ ...base, symbol: "SPAXX", kind: "cash_equivalent" }, lookup).assetClass).toBe("cash");
  });
  it("treats an option on an unknown underlying as equities, flagged", () => {
    expect(classify({ ...base, symbol: "NVDA 261218P00160000", kind: "option", underlying_symbol: "NVDA" }, lookup)).toMatchObject({
      assetClass: "equities",
      auto: true,
    });
  });
  it("leaves unknown other kinds unclassified", () => {
    expect(classify({ ...base, symbol: "WEIRD", kind: "other" }, lookup)).toMatchObject({ assetClass: "unclassified", auto: true });
    expect(classify({ ...base, symbol: "/ZZH7", kind: "future" }, lookup)).toMatchObject({ assetClass: "unclassified", auto: true });
  });
});

describe("manualAccountClass", () => {
  it("uses the account's own class first", () => {
    expect(manualAccountClass({ asset_class: "commodities", sub_class: "energy", account_type: "futures" })).toMatchObject({
      assetClass: "commodities",
      subClass: "energy",
      auto: false,
    });
  });
  it("counts the futures account as cash", () => {
    expect(manualAccountClass({ asset_class: null, sub_class: null, account_type: "futures" })).toMatchObject({ assetClass: "cash", auto: false });
  });
  it("leaves other manual accounts unclassified", () => {
    expect(manualAccountClass({ asset_class: null, sub_class: null, account_type: "brokerage" })).toMatchObject({ assetClass: "unclassified", auto: true });
  });
});
