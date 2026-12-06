import type { AccountType, PositionKind } from "@/types/database";

import type { ProviderPosition, ProviderTransaction } from "../types";

// Loose shapes of the SnapTrade responses we read (see spec §3). Fields are
// optional because SnapTrade omits what an institution doesn't report.
type RawInstrument = {
  kind?: string;
  symbol?: string;
  description?: string | null;
  option_type?: string;
  strike_price?: string | number;
  expiration_date?: string;
  multiplier?: string | number;
  underlying?: { symbol?: string } | null;
};
export type RawPosition = {
  instrument: RawInstrument;
  units?: string | number | null;
  price?: string | number | null;
  cost_basis?: string | number | null;
  currency?: string | null;
  cash_equivalent?: boolean;
};
export type RawTransaction = {
  transaction_id: string;
  type?: string;
  date?: string;
  description?: string | null;
  instrument?: RawInstrument | null;
  amount?: string | number | null;
  price?: string | number | null;
  units?: string | number | null;
};

export function num(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const KIND_MAP: Record<string, PositionKind> = {
  stock: "stock",
  adr: "stock",
  preferred_stock: "stock",
  etf: "etf",
  mutualfund: "mutual_fund",
  cef: "mutual_fund",
  bond: "bond",
  option: "option",
  future: "future",
};

export function toPosition(p: RawPosition): ProviderPosition {
  const ins = p.instrument ?? {};
  const kind: PositionKind = p.cash_equivalent ? "cash_equivalent" : (KIND_MAP[ins.kind ?? ""] ?? "other");
  const position: ProviderPosition = {
    symbol: ins.symbol ?? "?",
    description: ins.description ?? null,
    kind,
    units: num(p.units) ?? 0,
    price: num(p.price),
    multiplier: num(ins.multiplier) ?? 1,
    costBasisPerUnit: num(p.cost_basis),
    currency: p.currency ?? "USD",
    raw: p,
  };
  if (ins.kind === "option") {
    const type = ins.option_type?.toLowerCase();
    if (type === "call" || type === "put") position.optionType = type;
    position.strike = num(ins.strike_price) ?? undefined;
    position.expirationDate = ins.expiration_date;
    position.underlyingSymbol = ins.underlying?.symbol;
  }
  return position;
}

export function toAccountType(rawType: string): AccountType {
  const t = rawType.toUpperCase();
  if (t.includes("ROTH")) return "roth";
  if (t.includes("HSA")) return "hsa";
  if (t.includes("IRA") || t === "IRRL" || t.includes("SEP") || t.includes("SIMPLE")) return "ira";
  if (["INVESTMENTACCOUNT", "INDIVIDUAL", "JOINT", "MARGIN", "CASH", "BROKERAGE", "TOD"].some((k) => t.includes(k))) {
    return "brokerage";
  }
  return "other";
}

export function toTransaction(t: RawTransaction): ProviderTransaction {
  const ins = t.instrument;
  const txn: ProviderTransaction = {
    externalId: t.transaction_id,
    date: (t.date ?? "").slice(0, 10),
    type: t.type ?? "UNKNOWN",
    description: t.description ?? null,
    amount: num(t.amount),
    units: num(t.units),
    price: num(t.price),
    symbol: t.instrument?.symbol ?? null,
    instrumentKind: t.instrument?.kind ?? null,
    raw: t,
  };
  if (ins?.kind === "option") {
    const type = ins.option_type?.toLowerCase();
    if (type === "call" || type === "put") txn.optionType = type;
    if (ins.underlying?.symbol) txn.underlyingSymbol = ins.underlying.symbol;
  }
  return txn;
}
