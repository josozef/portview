// No "server-only" here so scripts can use it; callers pass keys.
import type { StyleInputs } from "@/lib/lookthrough/style";
import type { FundHolding, ShownRegion, SizeWeights } from "@/types/database";

/** EODHD writes share classes with a dash: "BRK.B" → "BRK-B.US". */
export function eodhdCode(symbol: string): string {
  return `${symbol.trim().toUpperCase().replace(/[./]/g, "-")}.US`;
}

/** Holding code back to our symbol style: "BRK-B" → "BRK.B". */
export function displaySymbol(code: string): string {
  return code.trim().toUpperCase().replace(/-/g, ".");
}

const FETCH_TIMEOUT_MS = 15_000;

export async function fetchEodhdFundamentals(symbol: string, apiKey: string): Promise<unknown> {
  const url = `https://eodhd.com/api/fundamentals/${encodeURIComponent(eodhdCode(symbol))}?api_token=${encodeURIComponent(apiKey)}&fmt=json`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`EODHD ${res.status} for ${symbol}`);
  return res.json();
}

const REGION_MAP: Record<string, ShownRegion> = {
  "North America": "North America",
  "United Kingdom": "Europe",
  "Europe Developed": "Europe",
  Japan: "Japan",
  Australasia: "Asia Pacific ex-Japan",
  "Asia Developed": "Asia Pacific ex-Japan",
  "Europe Emerging": "Emerging markets",
  "Asia Emerging": "Emerging markets",
  "Latin America": "Emerging markets",
  "Africa/Middle East": "Emerging markets",
};

export function shownRegion(eodhdRegion: string): ShownRegion {
  return REGION_MAP[eodhdRegion.trim()] ?? "Other";
}

const COUNTRY_REGION: Record<string, ShownRegion> = {
  US: "North America", CA: "North America",
  JP: "Japan",
  AU: "Asia Pacific ex-Japan", NZ: "Asia Pacific ex-Japan", HK: "Asia Pacific ex-Japan", SG: "Asia Pacific ex-Japan",
  KR: "Asia Pacific ex-Japan", TW: "Asia Pacific ex-Japan",
  CN: "Emerging markets", IN: "Emerging markets", BR: "Emerging markets", MX: "Emerging markets", ID: "Emerging markets",
  ZA: "Emerging markets", SA: "Emerging markets", TH: "Emerging markets", MY: "Emerging markets", PH: "Emerging markets",
  CL: "Emerging markets", PL: "Emerging markets", TR: "Emerging markets", AE: "Emerging markets",
};
const EUROPE = "GB IE FR DE NL BE LU CH AT IT ES PT DK SE NO FI IS".split(" ");
for (const c of EUROPE) COUNTRY_REGION[c] = "Europe";

export function regionForCountry(iso2: string | null): ShownRegion | null {
  if (!iso2) return null;
  return COUNTRY_REGION[iso2.trim().toUpperCase()] ?? "Other";
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const num = (v: unknown): number => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const equityPct = (v: unknown) => num(obj(v)["Equity_%"]) / 100;

export type ParsedFund = {
  usable: boolean;
  sectorWeights: Record<string, number>;
  regionWeights: Partial<Record<ShownRegion, number>>;
  sizeWeights: SizeWeights;
  holdings: FundHolding[];
  holdingsCount: number | null;
  sourceUpdatedAt: string | null;
};

/** A fund's look-through from EODHD fundamentals. Never throws; a placeholder or empty record comes back unusable. */
export function parseFund(raw: unknown): ParsedFund {
  const root = obj(raw);
  const etf = obj(root.ETF_Data);
  const sectorWeights: Record<string, number> = {};
  for (const [name, v] of Object.entries(obj(etf.Sector_Weights))) {
    const w = equityPct(v);
    if (w > 0) sectorWeights[name] = w;
  }
  const regionWeights: Partial<Record<ShownRegion, number>> = {};
  for (const [name, v] of Object.entries(obj(etf.World_Regions))) {
    const w = equityPct(v);
    if (w > 0) {
      const r = shownRegion(name);
      regionWeights[r] = (regionWeights[r] ?? 0) + w;
    }
  }
  const cap = obj(etf.Market_Capitalisation);
  const sizeWeights: SizeWeights = {
    large: (num(cap.Mega) + num(cap.Big)) / 100,
    mid: num(cap.Medium) / 100,
    small: (num(cap.Small) + num(cap.Micro)) / 100,
  };
  const holdings: FundHolding[] = Object.values(obj(etf.Holdings))
    .map((h) => {
      const o = obj(h);
      const code = str(o.Code);
      const region = str(o.Region);
      return code
        ? { symbol: displaySymbol(code), name: str(o.Name), sector: str(o.Sector), region: region ? shownRegion(region) : null, weight: num(o["Assets_%"]) / 100 }
        : null;
    })
    .filter((h): h is FundHolding => h !== null)
    .sort((a, b) => b.weight - a.weight);
  const count = num(etf.Holdings_Count);
  return {
    usable: holdings.length >= 2 || Object.keys(sectorWeights).length > 0,
    sectorWeights,
    regionWeights,
    sizeWeights,
    holdings,
    holdingsCount: count > 0 ? count : holdings.length || null,
    sourceUpdatedAt: str(obj(root.General).UpdatedAt),
  };
}

export type ParsedStock = {
  name: string | null;
  sector: string | null;
  industry: string | null;
  country: string | null;
  region: ShownRegion | null;
  marketCap: number | null;
  style: StyleInputs;
};

/** A number, or null when EODHD leaves it out (or sends 0 for "not applicable", as with EV/EBITDA for banks). */
const optNum = (v: unknown, zeroIsMissing = false): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || (zeroIsMissing && n === 0)) return null;
  return n;
};

export function parseStock(raw: unknown): ParsedStock {
  const root = obj(raw);
  const g = obj(root.General);
  const country = str(g.CountryISO);
  const h = obj(root.Highlights);
  const v = obj(root.Valuation);
  const cap = num(h.MarketCapitalization);
  return {
    name: str(g.Name),
    sector: str(g.Sector),
    industry: str(g.Industry),
    country,
    region: regionForCountry(country),
    marketCap: cap > 0 ? cap : null,
    style: {
      trailing_pe: optNum(v.TrailingPE, true),
      forward_pe: optNum(v.ForwardPE, true),
      price_book: optNum(v.PriceBookMRQ, true),
      price_sales: optNum(v.PriceSalesTTM, true),
      dividend_yield: optNum(h.DividendYield),
      revenue_growth: optNum(h.QuarterlyRevenueGrowthYOY),
      earnings_growth: optNum(h.QuarterlyEarningsGrowthYOY),
    },
  };
}
