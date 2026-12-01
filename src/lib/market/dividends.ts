// No "server-only" here so scripts can use it; callers pass keys.
import type { SupabaseClient } from "@supabase/supabase-js";

import { addDays, etToday } from "@/lib/dates";
import type { Database } from "@/types/database";

import { fetchTiingoDaily, type TiingoDailyRow } from "./tiingo";

type Db = SupabaseClient<Database>;

export type DividendEvent = { symbol: string; exDate: string; amountPerShare: number };

export const DIVIDEND_REFRESH_LIMIT = 40; // Tiingo free tier allows ~50 requests/hour
export const DIVIDEND_REFRESH_DAYS = 7;
export const DIVIDEND_HISTORY_DAYS = 730;
const DIVIDEND_KINDS = ["stock", "etf", "mutual_fund"] as const;

/** Tiingo writes share classes with a dash and lowercase ("BRK.B" → "brk-b"). */
export function tiingoSymbol(symbol: string): string {
  return symbol.replace(/[./]/g, "-").toLowerCase();
}

/** Dividend days only, with each amount divided by the splits after it so it matches today's shares. */
export function toDividendEvents(symbol: string, rows: TiingoDailyRow[]): DividendEvent[] {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const events: DividendEvent[] = [];
  let laterSplits = 1;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const r = sorted[i];
    if (r.divCash > 0) events.push({ symbol, exDate: r.date.slice(0, 10), amountPerShare: r.divCash / laterSplits });
    laterSplits *= r.splitFactor || 1;
  }
  return events.reverse();
}

/** Held symbols due for a refresh: never refreshed first, then oldest, at most `limit`. */
export function selectStaleSymbols(held: string[], refreshed: Map<string, string | null>, now: Date, limit: number): string[] {
  const cutoff = now.getTime() - DIVIDEND_REFRESH_DAYS * 86_400_000;
  return [...new Set(held)]
    .map((symbol) => ({ symbol, at: refreshed.get(symbol) ?? null }))
    .filter((s) => s.at === null || Date.parse(s.at) < cutoff)
    .sort((a, b) => (a.at === null ? (b.at === null ? 0 : -1) : b.at === null ? 1 : a.at.localeCompare(b.at)))
    .slice(0, limit)
    .map((s) => s.symbol);
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** Refresh per-share dividend history for held stocks and funds. Per-symbol failures are recorded, not thrown. */
export async function refreshDividendHistory(
  db: Db,
  apiKey: string,
  now: Date,
  fetcher: typeof fetchTiingoDaily = fetchTiingoDaily,
): Promise<{ refreshed: number; failed: number }> {
  const positions = check(await db.from("positions").select("symbol").in("kind", [...DIVIDEND_KINDS]));
  const known = check(await db.from("dividend_symbols").select("symbol, refreshed_at"));
  const refreshedAt = new Map((known ?? []).map((k) => [k.symbol, k.refreshed_at]));
  const due = selectStaleSymbols((positions ?? []).map((p) => p.symbol), refreshedAt, now, DIVIDEND_REFRESH_LIMIT);
  const start = addDays(etToday(now), -DIVIDEND_HISTORY_DAYS);

  let refreshed = 0;
  let failed = 0;
  for (const symbol of due) {
    let lastError: string | null = null;
    try {
      const events = toDividendEvents(symbol, await fetcher(tiingoSymbol(symbol), start, apiKey));
      check(await db.from("dividend_events").delete().eq("symbol", symbol).gte("ex_date", start));
      if (events.length) {
        check(await db.from("dividend_events").insert(events.map((e) => ({ symbol, ex_date: e.exDate, amount_per_share: e.amountPerShare }))));
      }
      refreshed++;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      failed++;
    }
    check(await db.from("dividend_symbols").upsert({ symbol, refreshed_at: now.toISOString(), last_error: lastError }));
  }
  return { refreshed, failed };
}
