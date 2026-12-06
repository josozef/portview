import { addDays } from "@/lib/dates";
import { seriesReturn, type PricePoint } from "@/lib/market/benchmarks";

/** How far back the read looks for recent trades (Joe chose 30 days; the sync keeps the same window). */
export const ACTIVITY_DAYS = 30;

export type ActivityTrade = {
  date: string;
  symbol: string;
  instrumentKind: string | null;
  action: "buy" | "sell";
  units: number;
  price: number | null;
  optionType: "call" | "put" | null;
  underlying: string | null;
};

export type ActivityPosition = {
  symbol: string;
  units: number;
  price: number | null;
};

/**
 * A recent change to one holding, as relative figures only. Options are grouped per underlying and type
 * ("KRE put"), like holdings. `sizePct` is the traded value as a share of total value; `moveSince` is the
 * price change from the average trade price to today (null when unknown or closed).
 */
export type RecentMove = {
  symbol: string;
  action: "opened" | "added" | "trimmed" | "closed";
  /** Whether the move was a buy or a sell (a sold option is "opened" by a sell). */
  side: "bought" | "sold";
  when: "this week" | "last two weeks" | "this month";
  sizePct: number;
  moveSince: number | null;
};

const EPS = 1e-9;
const multiplierOf = (t: ActivityTrade) => (t.instrumentKind === "option" ? 100 : 1);
const groupOf = (t: { symbol: string; optionType: string | null; underlying: string | null }) =>
  t.optionType && t.underlying ? `${t.underlying.trim().toUpperCase()} ${t.optionType}` : t.symbol.trim().toUpperCase();

function whenOf(date: string, today: string): RecentMove["when"] {
  if (date >= addDays(today, -7)) return "this week";
  if (date >= addDays(today, -14)) return "last two weeks";
  return "this month";
}

const round = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;

/**
 * Recent buys and sells netted per symbol against today's positions: a symbol held now but not before
 * the trades was opened; one held before and after was added to or trimmed; one no longer held was closed.
 */
export function recentMoves(args: { trades: ActivityTrade[]; positions: ActivityPosition[]; totalValue: number; today: string }): RecentMove[] {
  const { trades, positions, totalValue, today } = args;
  const since = addDays(today, -ACTIVITY_DAYS);
  const held = new Map<string, ActivityPosition>();
  for (const p of positions) {
    const k = p.symbol.trim().toUpperCase();
    const prev = held.get(k);
    held.set(k, prev ? { ...prev, units: prev.units + p.units } : { ...p });
  }

  type Acc = { group: string; net: number; value: number; boughtValue: number; boughtUnits: number; soldValue: number; soldUnits: number; last: string };
  const bySymbol = new Map<string, Acc>();
  for (const t of trades) {
    if (t.date < since || t.units <= 0) continue;
    const k = t.symbol.trim().toUpperCase();
    const a = bySymbol.get(k) ?? { group: groupOf(t), net: 0, value: 0, boughtValue: 0, boughtUnits: 0, soldValue: 0, soldUnits: 0, last: t.date };
    const signed = t.action === "buy" ? t.units : -t.units;
    const value = t.price === null ? 0 : t.units * t.price * multiplierOf(t);
    a.net += signed;
    a.value += value;
    if (t.price !== null) {
      if (t.action === "buy") {
        a.boughtValue += t.units * t.price;
        a.boughtUnits += t.units;
      } else {
        a.soldValue += t.units * t.price;
        a.soldUnits += t.units;
      }
    }
    if (t.date > a.last) a.last = t.date;
    bySymbol.set(k, a);
  }

  const moves = new Map<string, RecentMove>();
  for (const [symbol, a] of bySymbol) {
    if (Math.abs(a.net) < EPS) continue; // round trip inside the window
    const now = held.get(symbol)?.units ?? 0;
    const before = now - a.net;
    const side: RecentMove["side"] = a.net > 0 ? "bought" : "sold";
    let action: RecentMove["action"];
    if (Math.abs(now) < EPS) action = "closed";
    else if (Math.abs(before) < EPS || Math.sign(before) !== Math.sign(now)) action = "opened";
    else action = Math.abs(now) > Math.abs(before) ? "added" : "trimmed";

    const avg = side === "bought" ? (a.boughtUnits ? a.boughtValue / a.boughtUnits : null) : a.soldUnits ? a.soldValue / a.soldUnits : null;
    const price = held.get(symbol)?.price ?? null;
    const moveSince = action !== "closed" && avg && price !== null ? round(price / avg - 1, 3) : null;
    const sizePct = totalValue > 0 ? round(a.value / totalValue, 3) : 0;

    const key = `${a.group}:${action}:${side}`;
    const prev = moves.get(key);
    if (prev) {
      prev.sizePct = round(prev.sizePct + sizePct, 3);
      if (whenOf(a.last, today) === "this week") prev.when = "this week";
      prev.moveSince = prev.moveSince ?? moveSince;
    } else {
      moves.set(key, { symbol: a.group, action, side, when: whenOf(a.last, today), sizePct, moveSince });
    }
  }
  return [...moves.values()].sort((x, y) => y.sizePct - x.sizePct);
}

export type MarketMove = { symbol: string; oneMonth: number | null; threeMonths: number | null };

/** Benchmark price moves over the last one and three months: the backdrop for recent trades. */
export function marketMoves(prices: Record<string, PricePoint[]>, today: string): MarketMove[] {
  return Object.keys(prices)
    .sort()
    .map((symbol) => {
      const series = prices[symbol];
      const first = series.reduce<string | null>((m, p) => (m === null || p.date < m ? p.date : m), null);
      const r = (days: number) => {
        const start = addDays(today, -days);
        if (first === null || first > addDays(start, 5)) return null; // too little history for the window
        const v = seriesReturn(series, start, today);
        return v === null ? null : round(v, 3);
      };
      return { symbol, oneMonth: r(30), threeMonths: r(91) };
    });
}
