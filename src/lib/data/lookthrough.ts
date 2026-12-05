import "server-only";

import type { FundLite, ProfileLite } from "@/lib/lookthrough/compute";
import { BENCHMARK_FUND } from "@/lib/market/lookthrough-refresh";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Look-through data for these funds (plus SPY, the S&P comparison) and stocks. */
export async function loadLookThroughData(
  supabase: Supabase,
  fundSymbols: string[],
  stockSymbols: string[],
): Promise<{ funds: Map<string, FundLite>; profiles: Map<string, ProfileLite>; benchmark: FundLite | null }> {
  const fundList = [...new Set([BENCHMARK_FUND, ...fundSymbols])];
  const stockList = [...new Set(stockSymbols)];
  const [funds, profiles] = await Promise.all([
    supabase.from("fund_exposures").select("symbol, usable, sector_weights, region_weights, size_weights, holdings, source_updated_at").in("symbol", fundList),
    stockList.length
      ? supabase.from("security_profiles").select("symbol, name, sector, region, market_cap").in("symbol", stockList).is("last_error", null)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (funds.error) throw new Error(funds.error.message);
  if (profiles.error) throw new Error(profiles.error.message);
  const fundMap = new Map((funds.data ?? []).map((f) => [f.symbol, f as FundLite]));
  const profileMap = new Map(
    (profiles.data ?? []).map((p) => [p.symbol, { ...p, market_cap: p.market_cap === null ? null : Number(p.market_cap) } as ProfileLite]),
  );
  return { funds: fundMap, profiles: profileMap, benchmark: fundMap.get(BENCHMARK_FUND) ?? null };
}
