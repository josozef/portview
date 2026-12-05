import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";

import { refreshDividendHistory } from "./dividends";
import { refreshLookThrough, supabaseLookThroughStore } from "./lookthrough-refresh";
import { syncMarketData } from "./sync";

/** Nightly market data refresh; each part is skipped (not failed) until its API keys are set. */
export async function fetchMarketData(db: AdminClient, now: Date): Promise<void> {
  const tiingo = process.env.TIINGO_API_KEY;
  const fred = process.env.FRED_API_KEY;
  const eodhd = process.env.EODHD_API_KEY;
  if (tiingo) {
    if (fred) await syncMarketData(db, { tiingo, fred });
    await refreshDividendHistory(db, tiingo, now);
  }
  if (eodhd) await refreshLookThrough(supabaseLookThroughStore(db), eodhd, now);
}
