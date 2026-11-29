import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";

/** Fetches benchmark prices and risk-free rates. Implemented in Task 11. */
export async function fetchMarketData(db: AdminClient, now: Date): Promise<void> {
  void db;
  void now;
}
