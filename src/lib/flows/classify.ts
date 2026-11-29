import type { ProviderTransaction } from "@/lib/providers/types";
import type { FlowKind, FlowStatus } from "@/types/database";

export type ClassifiedFlow = { kind: FlowKind; amount: number | null; status: FlowStatus; isFuturesSweep: boolean };
export type PriceLookup = (symbol: string, date: string) => number | null;

// Spec §6.3. Transactions are only read to find money moving in or out.
const INFLOW_TYPES: Record<string, FlowKind> = {
  CONTRIBUTION: "deposit",
  DEPOSIT: "deposit",
  TRANSFER_IN: "transfer_in",
  ACAT_IN: "transfer_in",
};
const OUTFLOW_TYPES: Record<string, FlowKind> = {
  WITHDRAWAL: "withdrawal",
  DISTRIBUTION: "withdrawal",
  TRANSFER_OUT: "transfer_out",
  ACAT_OUT: "transfer_out",
};
const SECURITY_TRANSFER_TYPES = new Set(["JRNLSEC", "SECURITY_TRANSFER", "RECEIVE_SECURITIES", "DELIVER_SECURITIES"]);
// Part of return, not flows.
const NOT_FLOWS = new Set([
  "BUY", "SELL", "BUY_TO_OPEN", "BUY_TO_CLOSE", "SELL_TO_OPEN", "SELL_TO_CLOSE",
  "OPTIONEXPIRATION", "OPTIONASSIGNMENT", "OPTIONEXERCISE",
  "DIVIDEND", "REI", "INTEREST", "FEE", "TAX", "SPLIT", "ADJUSTMENT", "STOCK_DIVIDEND",
]);
const CASH_WORDS = ["ACH", "WIRE", "DEPOSIT", "TRANSFER", "CONTRIB", "FUNDS", "CHECK", "ELECTRONIC", "WITHDRAW"];

function looksLikeSecurity(t: ProviderTransaction): boolean {
  if (t.instrumentKind && t.instrumentKind !== "cash") return true;
  const desc = (t.description ?? "").toUpperCase();
  return desc !== "" && !CASH_WORDS.some((w) => desc.includes(w));
}

const flow = (kind: FlowKind, amount: number | null, status: FlowStatus, isFuturesSweep = false): ClassifiedFlow => ({
  kind,
  amount,
  status,
  isFuturesSweep,
});

export function classifyTransaction(t: ProviderTransaction, priceLookup: PriceLookup): ClassifiedFlow | null {
  const type = t.type.toUpperCase();
  const abs = t.amount === null ? null : Math.abs(t.amount);

  if (type.startsWith("SWEEP")) {
    if (!/futures/i.test(t.description ?? "") || abs === null) return null;
    return flow("internal", type === "SWEEP_OUT" ? -abs : abs, "auto", true);
  }

  if (INFLOW_TYPES[type]) return flow(INFLOW_TYPES[type], abs, looksLikeSecurity(t) || abs === null ? "needs_review" : "auto");
  if (OUTFLOW_TYPES[type]) return flow(OUTFLOW_TYPES[type], abs === null ? null : -abs, looksLikeSecurity(t) || abs === null ? "needs_review" : "auto");

  if (SECURITY_TRANSFER_TYPES.has(type)) {
    const units = t.units ?? 0;
    const kind: FlowKind = units < 0 ? "securities_out" : "securities_in";
    const price = t.price && t.price > 0 ? t.price : t.symbol ? priceLookup(t.symbol, t.date) : null;
    if (!price || units === 0) return flow(kind, null, "needs_review");
    return flow(kind, units * price, "auto");
  }

  if (NOT_FLOWS.has(type)) return null;

  // Unknown type: a cash movement with no security attached needs a human look.
  if (!t.amount || looksLikeSecurity({ ...t, description: null })) return null;
  return flow(t.amount > 0 ? "deposit" : "withdrawal", t.amount, "needs_review");
}
