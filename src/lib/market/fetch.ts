import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";

import { syncMarketData } from "./sync";

/** Nightly market data refresh; skipped (not failed) until the API keys are set. */
export async function fetchMarketData(db: AdminClient, now: Date): Promise<void> {
  void now;
  const tiingo = process.env.TIINGO_API_KEY;
  const fred = process.env.FRED_API_KEY;
  if (!tiingo || !fred) return;
  await syncMarketData(db, { tiingo, fred });
}
