import "server-only";

import { addDays } from "@/lib/dates";
import { DIVIDEND_LOOKBACK_DAYS, type ReceivedDividend } from "@/lib/dividends/compute";
import type { DividendEvent } from "@/lib/market/dividends";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Per-share history for held symbols, dividends received since Jan 1 last year, and when history was last refreshed. */
export async function loadDividendData(
  supabase: Supabase,
  accountIds: string[],
  symbols: string[],
  today: string,
): Promise<{ events: DividendEvent[]; received: ReceivedDividend[]; refreshedAt: string | null }> {
  const lastYearStart = `${Number(today.slice(0, 4)) - 1}-01-01`;
  const [events, received, refreshed] = await Promise.all([
    supabase.from("dividend_events").select("*").in("symbol", symbols).gte("ex_date", addDays(today, -DIVIDEND_LOOKBACK_DAYS)),
    supabase.from("dividends").select("account_id, symbol, pay_date, amount").in("account_id", accountIds).gte("pay_date", lastYearStart),
    supabase.from("dividend_symbols").select("refreshed_at").in("symbol", symbols).order("refreshed_at", { ascending: false, nullsFirst: false }).limit(1),
  ]);
  for (const r of [events, received, refreshed]) if (r.error) throw new Error(r.error.message);
  return {
    events: (events.data ?? []).map((e) => ({ symbol: e.symbol, exDate: e.ex_date, amountPerShare: Number(e.amount_per_share) })),
    received: (received.data ?? []).map((d) => ({ accountId: d.account_id, symbol: d.symbol, payDate: d.pay_date, amount: Number(d.amount) })),
    refreshedAt: refreshed.data?.[0]?.refreshed_at ?? null,
  };
}
