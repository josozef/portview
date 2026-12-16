import { accountMask } from "@/lib/privacy/mode";

export type GroupBy = "none" | "account" | "portfolio";
export const UNASSIGNED = "Unassigned";

export function parseGroupBy(v: string | undefined): GroupBy {
  if (v === "flat" || v === "none") return "none";
  if (v === "portfolio") return "portfolio";
  return "account";
}

export type GroupAccount = { id: string; display_name: string; portfolio_id: string | null; account_type?: string | null };
/** `mask` is set when the label is an account name, which privacy mode hides. */
export type RowGroup<R> = { key: string; label: string; mask?: string; accountIds: string[]; rows: R[] };

type Groupable = { accountId: string; marketValue: number | null };

const size = (rows: Groupable[]) => rows.reduce((s, r) => s + Math.abs(r.marketValue ?? 0), 0);

/**
 * Split rows into display groups. Every account passed in gets a group (possibly empty); largest
 * first. Portfolio groups are keyed by portfolio id and labeled from `portfolioNames`.
 */
export function groupRows<R extends Groupable>(
  rows: R[],
  accounts: GroupAccount[],
  by: GroupBy,
  portfolioNames: Map<string, string>,
): RowGroup<R>[] {
  if (by === "none") return [{ key: "all", label: "All holdings", accountIds: accounts.map((a) => a.id), rows }];

  const groups = new Map<string, RowGroup<R>>();
  for (const a of accounts) {
    const portfolio = a.portfolio_id && portfolioNames.has(a.portfolio_id) ? a.portfolio_id : null;
    const key = by === "account" ? a.id : (portfolio ?? UNASSIGNED);
    const label = by === "account" ? a.display_name : portfolio ? portfolioNames.get(portfolio)! : UNASSIGNED;
    const g = groups.get(key) ?? { key, label, ...(by === "account" && { mask: accountMask(a.account_type) }), accountIds: [], rows: [] };
    g.accountIds.push(a.id);
    groups.set(key, g);
  }
  const byAccount = new Map<string, RowGroup<R>>();
  for (const g of groups.values()) for (const id of g.accountIds) byAccount.set(id, g);
  for (const r of rows) byAccount.get(r.accountId)?.rows.push(r);

  return [...groups.values()].sort((x, y) => {
    if (by === "portfolio" && (x.key === UNASSIGNED) !== (y.key === UNASSIGNED)) return x.key === UNASSIGNED ? 1 : -1;
    return size(y.rows) - size(x.rows);
  });
}

export type HoldingsView = "detailed" | "dividends";

export function parseView(v: string | undefined): HoldingsView {
  return v === "dividends" ? "dividends" : "detailed";
}

/** Sum of the non-null values, or null when every value is null. */
export function sumOrNull(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
}
