import type { AssetClass, PositionKind, SubClass, Tables } from "@/types/database";

import type { ClassKey } from "./taxonomy";

export type ClassRule = { asset_class: AssetClass; sub_class: SubClass | null; direction: 1 | -1; tags: string[] };
export type ClassLookup = (key: string) => ClassRule | undefined;

const norm = (s: string) => s.trim().toUpperCase();

/** User rules win over shared ones. Keys are trimmed and upper-cased. */
export function makeLookup(shared: (ClassRule & { symbol: string })[], user: (ClassRule & { symbol: string })[]): ClassLookup {
  const map = new Map<string, ClassRule>();
  for (const r of [...shared, ...user]) map.set(norm(r.symbol), { asset_class: r.asset_class, sub_class: r.sub_class, direction: r.direction, tags: r.tags });
  return (key) => map.get(norm(key));
}

const FUTURES_CONTRACT = /^\/?(.+?)[FGHJKMNQUVXZ]\d{1,2}$/;

/** The symbol a position is classified by: an option's underlying, a future's root (as /ROOT), else its own symbol. */
export function classKeyFor(p: { symbol: string; kind: PositionKind; underlying_symbol: string | null }): string {
  if (p.kind === "option" && p.underlying_symbol?.trim()) return norm(p.underlying_symbol);
  const symbol = norm(p.symbol);
  if (p.kind === "future") {
    const m = symbol.match(FUTURES_CONTRACT);
    return `/${m ? m[1] : symbol.replace(/^\//, "")}`;
  }
  return symbol;
}

export type Classified = { assetClass: ClassKey; subClass: SubClass | null; direction: 1 | -1; tags: string[]; auto: boolean };

const BOND_FUND = /\b(bond|treasury|aggregate|income|fixed)\b/i;

function byKind(kind: PositionKind, description: string | null): ClassKey {
  switch (kind) {
    case "stock":
    case "option": // most underlyings are stocks; flagged so a fund underlying can be classified
      return "equities";
    case "etf":
    case "mutual_fund":
      return description && BOND_FUND.test(description) ? "bonds" : "equities";
    case "bond":
      return "bonds";
    case "cash_equivalent":
      return "cash";
    default:
      return "unclassified";
  }
}

/** What a position moves with: its symbol's rule, else a guess from its kind (marked auto). */
export function classify(
  p: { symbol: string; kind: PositionKind; description: string | null; underlying_symbol: string | null },
  lookup: ClassLookup,
): Classified {
  const rule = lookup(classKeyFor(p));
  if (rule) return { assetClass: rule.asset_class, subClass: rule.sub_class, direction: rule.direction, tags: rule.tags, auto: false };
  // A stock is an equity: certain enough not to flag. Fund and other fallbacks are guesses.
  return { assetClass: byKind(p.kind, p.description), subClass: null, direction: 1, tags: [], auto: p.kind !== "stock" };
}

/**
 * A manual account's class: its own setting, else Cash for the futures account (under
 * market-value sizing its net liq is collateral), else Unclassified.
 */
export function manualAccountClass(a: Pick<Tables<"accounts">, "asset_class" | "sub_class" | "account_type">): Classified {
  if (a.asset_class) return { assetClass: a.asset_class, subClass: a.sub_class, direction: 1, tags: [], auto: false };
  if (a.account_type === "futures") return { assetClass: "cash", subClass: null, direction: 1, tags: [], auto: false };
  return { assetClass: "unclassified", subClass: null, direction: 1, tags: [], auto: true };
}
