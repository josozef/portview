// No "server-only" here so scripts/backfill-market-data.ts can use it; callers pass keys.
import type { SupabaseClient } from "@supabase/supabase-js";

import { addDays } from "@/lib/dates";
import type { Database } from "@/types/database";

import { BENCHMARK_SYMBOLS } from "./benchmarks";
import { fetchFredDtb3 } from "./fred";
import { fetchTiingoAdjCloses } from "./tiingo";

export const MARKET_HISTORY_START = "2024-12-01";

type Db = SupabaseClient<Database>;

async function latestRateDate(db: Db): Promise<string | null> {
  const { data, error } = await db.from("risk_free_rates").select("rate_date").order("rate_date", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return data?.[0]?.rate_date ?? null;
}

type Fetchers = { tiingo: typeof fetchTiingoAdjCloses; fred: typeof fetchFredDtb3 };

/**
 * Upsert benchmark closes and risk-free rates.
 * Benchmark closes are refetched from the start of history each run: adjusted closes are
 * rewritten backward by every dividend or split, so an incremental fetch would leave older
 * rows on a stale basis and turn total returns into price returns (~3 requests of ~500 rows).
 * Rates are not adjusted, so they are fetched from the last stored date (overlapping two weeks).
 */
export async function syncMarketData(
  db: Db,
  keys: { tiingo: string; fred: string },
  fetchers: Fetchers = { tiingo: fetchTiingoAdjCloses, fred: fetchFredDtb3 },
): Promise<void> {
  for (const symbol of BENCHMARK_SYMBOLS) {
    const prices = await fetchers.tiingo(symbol, MARKET_HISTORY_START, keys.tiingo);
    if (prices.length) {
      const { error } = await db
        .from("benchmark_prices")
        .upsert(prices.map((p) => ({ symbol, price_date: p.date, adj_close: p.close })), { onConflict: "symbol,price_date" });
      if (error) throw new Error(error.message);
    }
  }
  const lastRate = await latestRateDate(db);
  const rates = await fetchers.fred(lastRate ? addDays(lastRate, -14) : MARKET_HISTORY_START, keys.fred);
  if (rates.length) {
    const { error } = await db
      .from("risk_free_rates")
      .upsert(rates.map((r) => ({ rate_date: r.date, annual_rate: r.annualRate })), { onConflict: "rate_date" });
    if (error) throw new Error(error.message);
  }
}
