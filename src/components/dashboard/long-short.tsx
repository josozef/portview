import type { ExposureSummary } from "@/lib/allocation/exposure";
import { cn } from "@/lib/utils";

const pct = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Long, short, net and gross exposure as shares of total value, with a bar around zero. */
export function LongShort({ exposure }: { exposure: ExposureSummary }) {
  const stats = [
    { label: "Long", value: exposure.longPct },
    { label: "Short", value: exposure.shortPct },
    { label: "Net", value: exposure.netPct },
    { label: "Gross", value: exposure.grossPct },
  ];
  // Scale: zero sits where the short side's share of the span puts it.
  const span = Math.max(exposure.longPct - exposure.shortPct, 0.0001);
  const zero = (-exposure.shortPct / span) * 100;

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-muted-foreground text-xs">{s.label}</dt>
            <dd className={cn("text-xl font-semibold tabular-nums", s.label === "Short" && s.value < 0 && "text-loss")}>{pct.format(s.value)}</dd>
          </div>
        ))}
      </dl>
      <div className="bg-muted relative h-3 rounded-full" aria-hidden>
        <div className="bg-loss absolute inset-y-0 rounded-l-full" style={{ left: 0, width: `${zero}%` }} />
        <div className="absolute inset-y-0 rounded-r-full" style={{ left: `${zero}%`, width: `${100 - zero}%`, backgroundColor: "var(--chart-1)" }} />
        <div className="bg-foreground absolute inset-y-[-3px] w-px" style={{ left: `${zero}%` }} />
      </div>
      <p className="text-muted-foreground text-xs">
        Market value as a share of total value. Cash isn&apos;t counted as long. Puts and inverse funds count as short. Futures exposure isn&apos;t
        included.
      </p>
    </div>
  );
}
