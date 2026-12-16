import { accountMask } from "@/lib/privacy/mode";
import type { PositionKind, Tables } from "@/types/database";

export type HoldingRow = {
  id: string;
  accountId: string;
  accountName: string;
  /** Shown instead of the name in privacy mode. */
  accountMask: string;
  symbol: string;
  description: string | null;
  kind: PositionKind;
  units: number;
  price: number | null;
  marketValue: number | null;
  costBasis: number | null;
  unrealized: number | null;
  unrealizedPct: number | null;
  weight: number;
  option?: { underlying: string | null; type: "call" | "put" | null; strike: number | null; expiration: string | null; dte: number | null };
};

type AccountLite = Pick<Tables<"accounts">, "id" | "display_name" | "include_in_totals" | "archived_at"> & { account_type?: string | null };

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export function buildHoldingRows(
  positions: Tables<"positions">[],
  accounts: AccountLite[],
  totalValue: number,
  today: string,
): HoldingRow[] {
  const visible = new Map(accounts.filter((a) => a.include_in_totals && !a.archived_at).map((a) => [a.id, a]));
  return positions
    .filter((p) => p.kind !== "cash_equivalent" && visible.has(p.account_id))
    .map((p) => {
      const marketValue = p.market_value === null ? null : Number(p.market_value);
      const costBasis = p.cost_basis_total === null ? null : Number(p.cost_basis_total);
      const unrealized = marketValue !== null && costBasis !== null ? marketValue - costBasis : null;
      const row: HoldingRow = {
        id: p.id,
        accountId: p.account_id,
        accountName: visible.get(p.account_id)!.display_name,
        accountMask: accountMask(visible.get(p.account_id)!.account_type),
        symbol: p.symbol,
        description: p.description,
        kind: p.kind,
        units: Number(p.units),
        price: p.price === null ? null : Number(p.price),
        marketValue,
        costBasis,
        unrealized,
        unrealizedPct: unrealized !== null && costBasis ? unrealized / Math.abs(costBasis) : null,
        weight: marketValue !== null && totalValue ? marketValue / totalValue : 0,
      };
      if (p.kind === "option") {
        row.option = {
          underlying: p.underlying_symbol,
          type: p.option_type,
          strike: p.strike === null ? null : Number(p.strike),
          expiration: p.expiration_date,
          dte: p.expiration_date ? daysBetween(today, p.expiration_date) : null,
        };
      }
      return row;
    });
}
