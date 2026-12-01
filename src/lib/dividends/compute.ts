import { addDays } from "@/lib/dates";
import type { HoldingRow } from "@/lib/holdings/rows";
import type { DividendEvent } from "@/lib/market/dividends";
import type { PositionKind } from "@/types/database";

export type Frequency = "Monthly" | "Quarterly" | "Semiannual" | "Annual";
export type ReceivedDividend = { accountId: string; symbol: string; payDate: string; amount: number };
export type DividendRow = HoldingRow & {
  annualPerShare: number | null;
  frequency: Frequency | null;
  yield: number | null;
  yieldOnCost: number | null;
  estAnnualIncome: number | null;
  received12m: number;
};

export const DIVIDEND_KINDS: PositionKind[] = ["stock", "etf", "mutual_fund"];

/** Within the trailing year ending today (exclusive of exactly a year ago). */
const inLastYear = (date: string, today: string) => date > addDays(today, -365) && date <= today;

/** Ex-date history loaded for the view: enough to see the last year of payments plus drift. */
export const DIVIDEND_LOOKBACK_DAYS = 400;

const DAY_MS = 86_400_000;
const PER_YEAR: Record<Frequency, number> = { Monthly: 12, Quarterly: 4, Semiannual: 2, Annual: 1 };

function frequencyFromGap(days: number): Frequency {
  if (days <= 45) return "Monthly";
  if (days <= 135) return "Quarterly";
  if (days <= 270) return "Semiannual";
  return "Annual";
}

/**
 * The payments that make up one year at the current schedule. The schedule comes from the median gap
 * between ex-dates, and the last N payments are used (N = payments per year), so ex-dates drifting a few
 * days across the 365-day boundary don't add or drop a payment. Null when nothing was paid in the last year.
 */
export function recentPayments(events: DividendEvent[], today: string): { frequency: Frequency; events: DividendEvent[]; annualPerShare: number } | null {
  const past = events
    .filter((e) => e.exDate <= today && e.exDate > addDays(today, -DIVIDEND_LOOKBACK_DAYS))
    .sort((a, b) => a.exDate.localeCompare(b.exDate));
  if (!past.length || !inLastYear(past[past.length - 1].exDate, today)) return null;
  const gaps = past.slice(1).map((e, i) => (Date.parse(e.exDate) - Date.parse(past[i].exDate)) / DAY_MS).sort((a, b) => a - b);
  const frequency = gaps.length ? frequencyFromGap(gaps[Math.floor(gaps.length / 2)]) : "Annual";
  const n = PER_YEAR[frequency];
  const lastN = past.slice(-n);
  // A newer payer with fewer than N payments so far: annualize their average.
  const annualPerShare = (lastN.reduce((s, e) => s + e.amountPerShare, 0) / lastN.length) * n;
  return { frequency, events: lastN, annualPerShare };
}

function eventsBySymbol(events: DividendEvent[]): Map<string, DividendEvent[]> {
  const map = new Map<string, DividendEvent[]>();
  for (const e of events) map.set(e.symbol, [...(map.get(e.symbol) ?? []), e]);
  return map;
}

export function buildDividendRows(rows: HoldingRow[], events: DividendEvent[], received: ReceivedDividend[], today: string): DividendRow[] {
  const bySymbol = eventsBySymbol(events);
  return rows
    .filter((r) => DIVIDEND_KINDS.includes(r.kind))
    .map((r) => {
      const recent = recentPayments(bySymbol.get(r.symbol) ?? [], today);
      const annualPerShare = recent?.annualPerShare ?? null;
      const estAnnualIncome = annualPerShare === null ? null : annualPerShare * r.units;
      const received12m = received
        .filter((d) => d.accountId === r.accountId && d.symbol === r.symbol && inLastYear(d.payDate, today))
        .reduce((s, d) => s + d.amount, 0);
      return {
        ...r,
        annualPerShare,
        frequency: recent?.frequency ?? null,
        yield: annualPerShare !== null && r.price ? annualPerShare / r.price : null,
        yieldOnCost: estAnnualIncome !== null && r.costBasis ? estAnnualIncome / Math.abs(r.costBasis) : null,
        estAnnualIncome,
        received12m,
      };
    });
}

export type DividendSort = "income" | "yield" | "yoc";

export function parseDividendSort(v: string | undefined): DividendSort {
  return v === "yield" || v === "yoc" ? v : "income";
}

const sortValue = (r: DividendRow, sort: DividendSort) =>
  sort === "yield" ? r.yield : sort === "yoc" ? r.yieldOnCost : r.estAnnualIncome;

export function sortDividendRows(rows: DividendRow[], sort: DividendSort): DividendRow[] {
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort);
    const y = sortValue(b, sort);
    if (x === null || y === null) return x === null ? (y === null ? 0 : 1) : -1;
    return y - x;
  });
}

export type YearTotals = {
  lastYear: { year: number; received: number };
  thisYear: { year: number; received: number; projectedRest: number };
  nextYear: { year: number; projected: number };
};

/** Received totals by calendar year, plus estimates: last year's ex-dates repeat one year later at current shares. */
export function yearTotals(rows: DividendRow[], events: DividendEvent[], received: ReceivedDividend[], today: string): YearTotals {
  const year = Number(today.slice(0, 4));
  const receivedIn = (y: number, upTo?: string) =>
    received.filter((d) => d.payDate.startsWith(`${y}-`) && (!upTo || d.payDate <= upTo)).reduce((s, d) => s + d.amount, 0);

  const bySymbol = eventsBySymbol(events);
  const yearEnd = `${year}-12-31`;
  let projectedRest = 0;
  for (const r of rows) {
    for (const e of recentPayments(bySymbol.get(r.symbol) ?? [], today)?.events ?? []) {
      const next = `${Number(e.exDate.slice(0, 4)) + 1}${e.exDate.slice(4)}`;
      if (next > today && next <= yearEnd) projectedRest += e.amountPerShare * r.units;
    }
  }

  return {
    lastYear: { year: year - 1, received: receivedIn(year - 1) },
    thisYear: { year, received: receivedIn(year, today), projectedRest },
    nextYear: { year: year + 1, projected: rows.reduce((s, r) => s + (r.estAnnualIncome ?? 0), 0) },
  };
}
