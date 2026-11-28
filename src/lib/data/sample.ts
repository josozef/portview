import type { Tables, Views } from "@/types/database";

/**
 * Placeholder data so pages render before Supabase is wired up.
 * Replace with queries via `@/lib/supabase/server` once the DB exists.
 */
export const sampleHoldings: Views<"holdings">[] = [
  { portfolio_id: "sample", symbol: "VTI", asset_class: "etf", quantity: 42, average_cost: 241.18, last_price: 285.4, price_as_of: null },
  { portfolio_id: "sample", symbol: "AAPL", asset_class: "stock", quantity: 15, average_cost: 178.5, last_price: 232.1, price_as_of: null },
  { portfolio_id: "sample", symbol: "BND", asset_class: "etf", quantity: 60, average_cost: 74.9, last_price: 73.25, price_as_of: null },
];

export const sampleTransactions: Tables<"transactions">[] = [
  { id: "1", portfolio_id: "sample", type: "deposit", symbol: null, asset_class: null, quantity: 0, price: 0, fees: 0, currency: "USD", executed_at: "2026-09-02T14:00:00Z", notes: "Initial funding", created_at: "2026-09-02T14:00:00Z" },
  { id: "2", portfolio_id: "sample", type: "buy", symbol: "VTI", asset_class: "etf", quantity: 42, price: 241.18, fees: 0, currency: "USD", executed_at: "2026-09-03T15:30:00Z", notes: null, created_at: "2026-09-03T15:30:00Z" },
  { id: "3", portfolio_id: "sample", type: "buy", symbol: "AAPL", asset_class: "stock", quantity: 15, price: 178.5, fees: 0, currency: "USD", executed_at: "2026-09-10T16:05:00Z", notes: null, created_at: "2026-09-10T16:05:00Z" },
  { id: "4", portfolio_id: "sample", type: "buy", symbol: "BND", asset_class: "etf", quantity: 60, price: 74.9, fees: 0, currency: "USD", executed_at: "2026-10-01T13:45:00Z", notes: null, created_at: "2026-10-01T13:45:00Z" },
];

export function summarize(holdings: Views<"holdings">[]) {
  let marketValue = 0;
  let costBasis = 0;
  for (const h of holdings) {
    marketValue += h.quantity * (h.last_price ?? h.average_cost);
    costBasis += h.quantity * h.average_cost;
  }
  const gain = marketValue - costBasis;
  return { marketValue, costBasis, gain, gainPct: costBasis ? gain / costBasis : 0 };
}
