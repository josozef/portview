import { parsePortfolioId } from "@/lib/portfolios/portfolios";
import type { PositionInput } from "@/lib/sync/types";
import type { AccountSource, AccountType, PositionKind } from "@/types/database";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const ACCOUNT_TYPES: AccountType[] = ["brokerage", "ira", "roth", "hsa", "futures", "other"];

export type ManualAccountInput = {
  display_name: string;
  account_type: AccountType;
  portfolio_id?: string;
  linked_account_id?: string;
};

export type ManualValueInput = { as_of_date: string; total_value: number; cash_value?: number };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** "$12,345.60" → 12345.6; blank → undefined; garbage → NaN. */
export function parseAmount(raw: string): number | undefined {
  const cleaned = raw.replace(/[$,\s]/g, "");
  if (!cleaned) return undefined;
  return /^-?\d*\.?\d+$/.test(cleaned) ? Number(cleaned) : NaN;
}

function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function parseManualAccount(form: FormData): Parsed<ManualAccountInput> {
  const display_name = text(form, "display_name");
  const account_type = text(form, "account_type") as AccountType;
  const portfolio = parsePortfolioId(text(form, "portfolio_id"));
  const linked = text(form, "linked_account_id");
  if (!display_name || display_name.length > 100) return { ok: false, error: "Enter a name of up to 100 characters." };
  if (!ACCOUNT_TYPES.includes(account_type)) return { ok: false, error: "Choose an account type." };
  if (!portfolio.ok) return portfolio;
  return {
    ok: true,
    value: { display_name, account_type, ...(portfolio.value ? { portfolio_id: portfolio.value } : {}), ...(linked ? { linked_account_id: linked } : {}) },
  };
}

export function parseManualValue(form: FormData, today: string): Parsed<ManualValueInput> {
  const as_of_date = text(form, "as_of_date");
  if (!isIsoDate(as_of_date)) return { ok: false, error: "Enter a valid date." };
  if (as_of_date > today) return { ok: false, error: "The date can't be in the future." };
  const total = parseAmount(text(form, "total_value"));
  if (total === undefined || !Number.isFinite(total)) return { ok: false, error: "Enter the account value (net liquidation)." };
  const cash = parseAmount(text(form, "cash_value"));
  if (cash !== undefined && !Number.isFinite(cash)) return { ok: false, error: "Cash must be a number." };
  return { ok: true, value: { as_of_date, total_value: total, ...(cash !== undefined ? { cash_value: cash } : {}) } };
}

export type ManualPositionRow = {
  symbol: string;
  description?: string | null;
  kind: PositionKind;
  units: number;
  price: number | null;
  multiplier: number;
};

/** Same market-value rule as synced positions: units × price × multiplier. */
export function manualPosition(row: ManualPositionRow): PositionInput {
  return {
    symbol: row.symbol.trim(),
    description: row.description?.trim() || null,
    kind: row.kind,
    units: row.units,
    price: row.price,
    multiplier: row.multiplier,
    marketValue: row.price === null ? null : row.units * row.price * row.multiplier,
    costBasisTotal: null,
    currency: "USD",
    underlyingSymbol: null,
    optionType: null,
    strike: null,
    expirationDate: null,
    raw: null,
  };
}

/**
 * Who may enter a value for which date. Manual accounts: any date. Synced accounts: only a
 * starting value (e.g. December 31) dated before their first sync, for when SnapTrade's
 * balance history isn't available (spec §6.4); it never overwrites synced data.
 */
export function valueEntryError(args: { source: AccountSource; firstSyncDate: string | null; asOfDate: string }): string | null {
  if (args.source === "manual") return null;
  if (!args.firstSyncDate) return "This account needs its first sync before you can enter an earlier value.";
  if (args.asOfDate >= args.firstSyncDate) return `Synced accounts only take values dated before their first sync (${args.firstSyncDate}).`;
  return null;
}
