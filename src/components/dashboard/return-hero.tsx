import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PERIOD_LABEL, type Performance } from "@/lib/dashboard/performance";
import { cn, formatCurrency } from "@/lib/utils";
import { Private } from "@/components/privacy/private";

import { benchShort, dateRange, pct1 } from "./perf-format";

/** Period return, dollar gain, and bars against every benchmark. */
export function ReturnHero({ perf }: { perf: Performance }) {
  const rows = [
    { id: "portfolio", label: "Portfolio", value: perf.twr },
    ...perf.benchmarks.map((b) => ({ id: b.id, label: benchShort(b.id), value: b.return })),
  ];
  const max = Math.max(...rows.map((r) => Math.abs(r.value ?? 0)), 1e-9);
  const tone = (v: number | null) => (v === null || perf.incomplete ? undefined : v > 0 ? "text-gain" : v < 0 ? "text-loss" : undefined);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardDescription>{PERIOD_LABEL[perf.period]} return</CardDescription>
        <p className="text-muted-foreground text-xs">
          {perf.start && perf.end ? `${dateRange(perf.start, perf.end)} · time-weighted` : "No history yet"}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div>
          <CardTitle className={cn("text-4xl font-semibold tabular-nums", tone(perf.twr))}>
            {perf.twr === null ? "—" : pct1(perf.twr, true)}
          </CardTitle>
          {perf.dollarGain !== null && (
            <p className="text-muted-foreground mt-1 text-sm tabular-nums">
              <Private>
                {perf.dollarGain >= 0 ? "+" : "−"}
                {formatCurrency(Math.abs(perf.dollarGain))}
              </Private>{" "}
              gain after deposits and withdrawals
            </p>
          )}
          {perf.incomplete && (
            <p className="text-muted-foreground mt-1 text-xs">Some flows in this period have no amount, so this return is unreliable.</p>
          )}
        </div>
        <div className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-x-3 gap-y-2.5 text-sm">
          {rows.map((r) => (
            <div key={r.id} className="contents">
              <span className={r.id === "portfolio" ? "font-medium" : "text-muted-foreground"}>{r.label}</span>
              <div className="bg-muted h-2 overflow-hidden rounded-full">
                {r.value !== null && (
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(Math.abs(r.value) / max) * 100}%`,
                      background: r.value < 0 ? "var(--viz-short)" : r.id === "portfolio" ? "var(--viz-6)" : "var(--muted-foreground)",
                      opacity: r.id === "portfolio" || r.value < 0 ? 1 : 0.45,
                    }}
                  />
                )}
              </div>
              <span className="text-right tabular-nums">{r.value === null ? "—" : pct1(r.value)}</span>
            </div>
          ))}
        </div>
        {perf.estimated && (
          <p className="text-muted-foreground/70 text-[11px] leading-snug">
            Includes estimated values: balance history from before the first sync, or a stale manual value.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
