import { describe, expect, it } from "vitest";

import spy from "./fixtures/eodhd-spy.json";
import { displaySymbol, eodhdCode, parseFund, parseStock, regionForCountry, shownRegion } from "./eodhd";

describe("symbols", () => {
  it("builds EODHD codes", () => {
    expect(eodhdCode("SPY")).toBe("SPY.US");
    expect(eodhdCode("brk.b")).toBe("BRK-B.US");
  });
  it("turns holding codes back into display symbols", () => {
    expect(displaySymbol("AAPL")).toBe("AAPL");
    expect(displaySymbol("BRK-B")).toBe("BRK.B");
  });
});

describe("regions", () => {
  it("maps EODHD regions to the shown ones", () => {
    expect(shownRegion("United Kingdom")).toBe("Europe");
    expect(shownRegion("Europe Developed")).toBe("Europe");
    expect(shownRegion("Asia Developed")).toBe("Asia Pacific ex-Japan");
    expect(shownRegion("Latin America")).toBe("Emerging markets");
    expect(shownRegion("Mars")).toBe("Other");
  });
  it("maps countries", () => {
    expect(regionForCountry("US")).toBe("North America");
    expect(regionForCountry("JP")).toBe("Japan");
    expect(regionForCountry("DE")).toBe("Europe");
    expect(regionForCountry("CN")).toBe("Emerging markets");
    expect(regionForCountry(null)).toBeNull();
  });
});

describe("parseFund", () => {
  const f = parseFund(spy);
  it("reads sector weights as fractions", () => {
    expect(f.usable).toBe(true);
    expect(f.sectorWeights.Technology).toBeCloseTo(0.334);
  });
  it("combines regions", () => {
    expect(f.regionWeights.Europe).toBeCloseTo(0.02);
    expect(f.regionWeights["North America"]).toBeCloseTo(0.975);
    expect(f.regionWeights["Emerging markets"]).toBeCloseTo(0.002);
  });
  it("combines size buckets", () => {
    expect(f.sizeWeights.large).toBeCloseTo(0.7985);
    expect(f.sizeWeights.mid).toBeCloseTo(0.171);
    expect(f.sizeWeights.small).toBeCloseTo(0.0305);
  });
  it("reads holdings with display symbols", () => {
    expect(f.holdings[0]).toEqual({ symbol: "AAPL", name: "Apple Inc", sector: "Technology", region: "North America", weight: 0.085524 });
    expect(f.holdings.map((h) => h.symbol)).toContain("BRK.B");
    expect(f.holdingsCount).toBe(503);
    expect(f.sourceUpdatedAt).toBe("2026-12-05");
  });
  it("marks a placeholder fund unusable", () => {
    const placeholder = {
      General: { UpdatedAt: "2026-12-05" },
      ETF_Data: { Sector_Weights: { Technology: { "Equity_%": "0" } }, Holdings: { "X.US": { Code: "MISXX", "Assets_%": 100 } } },
    };
    expect(parseFund(placeholder).usable).toBe(false);
  });
  it("never throws on junk", () => {
    expect(parseFund({}).usable).toBe(false);
    expect(parseFund(null).usable).toBe(false);
  });
});

describe("parseStock", () => {
  it("reads sector, country and market cap", () => {
    const s = parseStock({
      General: { Name: "NVIDIA Corp", Sector: "Technology", Industry: "Semiconductors", CountryISO: "US" },
      Highlights: { MarketCapitalization: 3351845011456 },
    });
    expect(s).toMatchObject({ name: "NVIDIA Corp", sector: "Technology", industry: "Semiconductors", country: "US", region: "North America", marketCap: 3351845011456 });
  });
  it("reads valuation and growth for the style box (JPM, as EODHD returned it)", () => {
    const s = parseStock({
      Valuation: { TrailingPE: 13.3326, ForwardPE: 12.1507, PriceSalesTTM: 4.4255, PriceBookMRQ: 2.3472, EnterpriseValueEbitda: 0 },
      Highlights: { MarketCapitalization: 844085526528, DividendYield: 0.0192, QuarterlyRevenueGrowthYOY: 0.102, QuarterlyEarningsGrowthYOY: 0.099 },
    });
    expect(s.style).toEqual({
      trailing_pe: 13.3326,
      forward_pe: 12.1507,
      price_book: 2.3472,
      price_sales: 4.4255,
      dividend_yield: 0.0192,
      revenue_growth: 0.102,
      earnings_growth: 0.099,
    });
  });
  it("handles missing fields", () => {
    expect(parseStock({})).toEqual({
      name: null, sector: null, industry: null, country: null, region: null, marketCap: null,
      style: { trailing_pe: null, forward_pe: null, price_book: null, price_sales: null, dividend_yield: null, revenue_growth: null, earnings_growth: null },
    });
  });
});
