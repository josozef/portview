import { describe, expect, it } from "vitest";

import { makeLookup, type ClassRule } from "@/lib/allocation/classify";

import { rowClass, sectorFor } from "./classes";

const rule = (symbol: string, r: Partial<ClassRule>): ClassRule & { symbol: string } => ({
  symbol,
  asset_class: "equities",
  sub_class: null,
  direction: 1,
  tags: [],
  ...r,
});

const sources = (stocks: Record<string, string>, funds: Record<string, Record<string, number>> = {}) => ({
  stockSector: (s: string) => stocks[s],
  fundSectors: (s: string) => funds[s],
  isStock: (s: string) => s in stocks,
});

function lookups(shared: (ClassRule & { symbol: string })[], user: (ClassRule & { symbol: string })[]) {
  const userMap = new Map(user.map((u) => [u.symbol, u]));
  return { shared: makeLookup(shared, []), user: (k: string) => userMap.get(k) };
}

const stock = { symbol: "AAPL", kind: "stock" as const, underlying_symbol: null };

describe("sectorFor", () => {
  it("uses a stock's own sector, with one name for EODHD's variants", () => {
    expect(sectorFor("AAPL", "equities", sources({ AAPL: "Information Technology" }))).toEqual({ sector: "Technology", sectorDetail: null });
  });
  it("names a concentrated fund by its sector", () => {
    const src = sources({}, { XLE: { Energy: 0.95, Utilities: 0.05 } });
    expect(sectorFor("XLE", "equities", src).sector).toBe("Energy");
  });
  it("calls a broad fund Diversified and lists its largest sectors", () => {
    const src = sources({}, { VTI: { Technology: 0.3, "Information Technology": 0.02, Healthcare: 0.12, Financial: 0.1, Energy: 0.04 } });
    expect(sectorFor("VTI", "equities", src)).toEqual({ sector: "Diversified", sectorDetail: "Technology 55%, Healthcare 21%, Financial Services 17%" });
  });
  it("leaves non-equity holdings without a sector", () => {
    expect(sectorFor("GLD", "commodities", sources({ GLD: "Basic Materials" }))).toEqual({ sector: null, sectorDetail: null });
  });
  it("is blank when nothing is known", () => {
    expect(sectorFor("ZZZ", "equities", sources({})).sector).toBeNull();
  });
});

describe("rowClass", () => {
  it("counts a stock as Equities without asking", () => {
    const c = rowClass(stock, lookups([], []), sources({ AAPL: "Technology" }));
    expect(c).toMatchObject({ key: "AAPL", label: "Equities", needsClass: false, mine: null, defaultLabel: "Equities", defaultValue: "equities", sector: "Technology" });
  });
  it("asks for a class for a fund with no rule, and still shows its sector", () => {
    const kre = { symbol: "KRE", kind: "etf" as const, underlying_symbol: null };
    const c = rowClass(kre, lookups([], []), sources({}, { KRE: { Financial: 1 } }));
    expect(c).toMatchObject({ label: null, needsClass: true, defaultLabel: null, defaultValue: null, sector: "Financial Services" });
  });
  it("lets the user's choice win and remembers the default", () => {
    const gld = { symbol: "GLD", kind: "etf" as const, underlying_symbol: null };
    const c = rowClass(gld, lookups([rule("GLD", {})], [rule("GLD", { asset_class: "commodities", sub_class: "precious_metals" })]), sources({}));
    expect(c).toMatchObject({ label: "Commodities · Precious metals", needsClass: false, mine: "commodities:precious_metals", defaultLabel: "Equities", sector: null });
  });
  it("classifies an option on a stock as Equities, and one on an unknown fund as needing a class", () => {
    const onStock = { symbol: "NVDA 261218P160", kind: "option" as const, underlying_symbol: "nvda" };
    expect(rowClass(onStock, lookups([], []), sources({ NVDA: "Technology" }))).toMatchObject({ key: "NVDA", label: "Equities", needsClass: false });
    const onFund = { symbol: "XLP 261218C80", kind: "option" as const, underlying_symbol: "XLP" };
    expect(rowClass(onFund, lookups([], []), sources({}))).toMatchObject({ key: "XLP", needsClass: true });
  });
  it("uses a shared rule for an option's underlying fund", () => {
    const opt = { symbol: "SPY 250117C500", kind: "option" as const, underlying_symbol: "spy" };
    const c = rowClass(opt, lookups([rule("SPY", {})], []), sources({}, { SPY: { Technology: 0.3, Healthcare: 0.7 } }));
    expect(c).toMatchObject({ key: "SPY", label: "Equities", sector: "Healthcare" });
  });
  it("flags an inverse fund and asks for a class for a future", () => {
    const sh = { symbol: "SH", kind: "etf" as const, underlying_symbol: null };
    expect(rowClass(sh, lookups([rule("SH", { direction: -1 })], []), sources({})).inverse).toBe(true);
    const fut = { symbol: "/ZNH6", kind: "future" as const, underlying_symbol: null };
    expect(rowClass(fut, lookups([], []), sources({}))).toMatchObject({ key: "/ZN", needsClass: true });
  });
});
