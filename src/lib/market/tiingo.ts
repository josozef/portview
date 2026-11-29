import type { PricePoint } from "./benchmarks";

/** Adjusted daily closes from Tiingo (free tier). */
export async function fetchTiingoAdjCloses(symbol: string, startDate: string, apiKey: string): Promise<PricePoint[]> {
  const url = `https://api.tiingo.com/tiingo/daily/${encodeURIComponent(symbol)}/prices?startDate=${startDate}&token=${apiKey}`;
  const res = await fetch(url, { headers: { "Content-Type": "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`Tiingo ${symbol}: HTTP ${res.status}`);
  const rows = (await res.json()) as { date: string; adjClose: number }[];
  return rows.filter((r) => Number.isFinite(r.adjClose)).map((r) => ({ date: r.date.slice(0, 10), close: r.adjClose }));
}
