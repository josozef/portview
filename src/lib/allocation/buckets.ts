import type { PositionKind } from "@/types/database";

export type Bucket = "cash" | "equities" | "bonds" | "options" | "futures" | "other";

export const BUCKET_ORDER: Bucket[] = ["equities", "bonds", "options", "futures", "other", "cash"];

export const BUCKET_LABEL: Record<Bucket, string> = {
  cash: "Cash",
  equities: "Equities",
  bonds: "Bonds",
  options: "Options",
  futures: "Futures",
  other: "Other",
};

const BOND_FUND = /\b(bond|treasury|aggregate|income|fixed)\b/i;

export function bucketFor(p: { kind: PositionKind; description: string | null }): Bucket {
  switch (p.kind) {
    case "bond":
      return "bonds";
    case "option":
      return "options";
    case "future":
      return "futures";
    case "cash_equivalent":
      return "cash";
    case "etf":
    case "mutual_fund":
      return p.description && BOND_FUND.test(p.description) ? "bonds" : "equities";
    case "stock":
      return "equities";
    default:
      return "other";
  }
}

export type AllocationRow = { bucket: Bucket; value: number; pct: number };

/**
 * Splits totalValue into buckets. Cash is the sum of account cash, which already
 * includes cash-equivalent positions (money market), so those positions are skipped.
 * Buckets can be negative (short options); percentages still sum to 1 when the
 * parts add up to totalValue.
 */
export function allocate(
  positions: { kind: PositionKind; description: string | null; market_value: number | null }[],
  cashByAccount: Map<string, number>,
  totalValue: number,
): AllocationRow[] {
  const values = new Map<Bucket, number>();
  for (const p of positions) {
    const bucket = bucketFor(p);
    if (bucket === "cash") continue;
    values.set(bucket, (values.get(bucket) ?? 0) + Number(p.market_value ?? 0));
  }
  let cash = 0;
  for (const v of cashByAccount.values()) cash += v;
  values.set("cash", cash);

  return BUCKET_ORDER.filter((b) => (values.get(b) ?? 0) !== 0).map((bucket) => {
    const value = values.get(bucket) ?? 0;
    return { bucket, value, pct: totalValue ? value / totalValue : 0 };
  });
}
