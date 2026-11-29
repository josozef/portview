import { BUCKET_LABEL, type AllocationRow } from "@/lib/allocation/buckets";
import { cn, formatCurrency } from "@/lib/utils";

const pct = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** One bar per bucket; negative buckets (short options) extend left of zero. */
export function Allocation({ rows }: { rows: AllocationRow[] }) {
  if (!rows.length) return <p className="text-muted-foreground text-sm">No positions yet.</p>;
  const hasNegative = rows.some((r) => r.pct < 0);
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.pct)), 0.0001);
  const negShare = hasNegative ? Math.max(...rows.filter((r) => r.pct < 0).map((r) => -r.pct)) / maxAbs : 0;
  const zero = (negShare / (1 + negShare)) * 100;

  return (
    <ul className="grid grid-cols-[6rem_1fr_auto] items-center gap-3 text-sm">
      {rows.map((r) => {
        const width = (Math.abs(r.pct) / maxAbs) * (r.pct < 0 ? zero : 100 - zero);
        return (
          <li key={r.bucket} className="contents">
            <span>{BUCKET_LABEL[r.bucket]}</span>
            <div className="bg-muted relative h-2.5 rounded-full" title={`${BUCKET_LABEL[r.bucket]}: ${formatCurrency(r.value)}`}>
              {hasNegative && <div className="bg-foreground/40 absolute inset-y-[-3px] w-px" style={{ left: `${zero}%` }} />}
              <div
                className={cn("absolute inset-y-0 rounded-full", r.pct < 0 ? "bg-loss" : "")}
                style={{
                  left: r.pct < 0 ? `${zero - width}%` : `${zero}%`,
                  width: `${width}%`,
                  backgroundColor: r.pct < 0 ? undefined : "var(--chart-1)",
                }}
              />
            </div>
            <span className={cn("text-right whitespace-nowrap tabular-nums", r.pct < 0 && "text-loss")}>
              {pct.format(r.pct)} <span className="text-muted-foreground">· {formatCurrency(r.value)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
