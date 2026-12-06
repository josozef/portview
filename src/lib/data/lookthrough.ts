import "server-only";

import { sizeOf, type FundLite, type ProfileLite, type StockStyle } from "@/lib/lookthrough/compute";
import { buildStyleModel, type StyleInputs } from "@/lib/lookthrough/style";
import { BENCHMARK_FUND } from "@/lib/market/lookthrough-refresh";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const STYLE_COLUMNS = "symbol, market_cap, trailing_pe, forward_pe, price_book, price_sales, dividend_yield, revenue_growth, earnings_growth";
const CHUNK = 200;

type StyleRow = { symbol: string; market_cap: number | null } & StyleInputs;
const toNum = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Style inputs for many symbols, a chunk at a time (long `in` lists overflow the URL). */
async function loadStyleRows(supabase: Supabase, symbols: string[]): Promise<Map<string, StyleRow>> {
  const out = new Map<string, StyleRow>();
  for (let i = 0; i < symbols.length; i += CHUNK) {
    const { data, error } = await supabase.from("security_profiles").select(STYLE_COLUMNS).in("symbol", symbols.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
    for (const r of data ?? []) {
      out.set(r.symbol, {
        symbol: r.symbol,
        market_cap: toNum(r.market_cap),
        trailing_pe: toNum(r.trailing_pe),
        forward_pe: toNum(r.forward_pe),
        price_book: toNum(r.price_book),
        price_sales: toNum(r.price_sales),
        dividend_yield: toNum(r.dividend_yield),
        revenue_growth: toNum(r.revenue_growth),
        earnings_growth: toNum(r.earnings_growth),
      });
    }
  }
  return out;
}

/** Look-through data for these funds (plus SPY, the S&P comparison) and stocks, and each stock's style. */
export async function loadLookThroughData(
  supabase: Supabase,
  fundSymbols: string[],
  stockSymbols: string[],
): Promise<{
  funds: Map<string, FundLite>;
  profiles: Map<string, ProfileLite>;
  benchmark: FundLite | null;
  styleOf: (symbol: string) => StockStyle;
}> {
  const fundList = [...new Set([BENCHMARK_FUND, ...fundSymbols])];
  const stockList = [...new Set(stockSymbols)];
  const [funds, profiles] = await Promise.all([
    supabase.from("fund_exposures").select("symbol, usable, sector_weights, region_weights, size_weights, holdings, source_updated_at").in("symbol", fundList),
    stockList.length
      ? supabase.from("security_profiles").select("symbol, name, sector, region, market_cap").in("symbol", stockList)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (funds.error) throw new Error(funds.error.message);
  if (profiles.error) throw new Error(profiles.error.message);
  const fundMap = new Map((funds.data ?? []).map((f) => [f.symbol, f as FundLite]));
  const profileMap = new Map(
    (profiles.data ?? []).map((p) => [p.symbol, { ...p, market_cap: p.market_cap === null ? null : Number(p.market_cap) } as ProfileLite]),
  );

  // Style: rank every stock against the S&P 500's own holdings.
  const benchmark = fundMap.get(BENCHMARK_FUND) ?? null;
  const referenceSymbols = (benchmark?.holdings ?? []).map((h) => h.symbol);
  const holdingSymbols = [...fundMap.values()].flatMap((f) => (f.holdings ?? []).map((h) => h.symbol));
  const styleRows = await loadStyleRows(supabase, [...new Set([...stockList, ...referenceSymbols, ...holdingSymbols])]);
  const model = buildStyleModel(referenceSymbols.flatMap((s) => styleRows.get(s) ?? []));
  const styleOf = (symbol: string): StockStyle => {
    const row = styleRows.get(symbol.trim().toUpperCase());
    if (!row) return { size: null, style: null };
    return { size: sizeOf(row.market_cap), style: model?.classify(row) ?? null };
  };

  return { funds: fundMap, profiles: profileMap, benchmark, styleOf };
}
