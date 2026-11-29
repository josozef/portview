// One-time backfill of benchmark prices and T-bill rates (docs/setup.md step 5).
// Usage: npx tsx --env-file=.env.local scripts/backfill-market-data.ts
import { createClient } from "@supabase/supabase-js";

import { syncMarketData } from "../src/lib/market/sync";
import type { Database } from "../src/types/database";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, TIINGO_API_KEY: tiingo, FRED_API_KEY: fred } = process.env;
if (!url || !key || !tiingo || !fred) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, TIINGO_API_KEY and FRED_API_KEY.");
  process.exit(1);
}

const db = createClient<Database>(url, key, { auth: { persistSession: false } });
syncMarketData(db, { tiingo, fred })
  .then(() => console.log("Market data backfilled."))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
