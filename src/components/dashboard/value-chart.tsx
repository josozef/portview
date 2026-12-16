"use client";

import { useMemo, useState } from "react";

import { benchShort, pct1 } from "@/components/dashboard/perf-format";
import { formatCurrency } from "@/lib/utils";
import { Private } from "@/components/privacy/private";

export type ChartPoint = { date: string; value: number; portfolio: number; benches: Record<string, number | null>; estimated: boolean };

const W = 800;
const H = 240;

/** Benchmark line styles, in legend order. Monochrome per the design: grey and greens, told apart by dash. */
const BENCH_STYLE: Record<string, { color: string; dash: string }> = {
  SPY: { color: "var(--muted-foreground)", dash: "5 4" },
  QQQ: { color: "var(--viz-4)", dash: "2 3" },
  "60/40": { color: "var(--viz-7)", dash: "9 3 2 3" },
};

const dateLabel = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) ticks.push(Math.round(t / step) * step);
  return ticks;
}

const pctLabel = (v: number) => (Math.abs(v) < 1e-9 ? "0%" : `${v > 0 ? "+" : "−"}${Math.round(Math.abs(v) * 100)}%`);
/** "$250K", "$1.2M". Hand-rolled: compact Intl output differs between Node and browsers (hydration). */
function compact(v: number): string {
  const abs = Math.abs(v);
  const [div, suffix] = abs >= 1e6 ? [1e6, "M"] : abs >= 1e3 ? [1e3, "K"] : [1, ""];
  const n = Math.round((abs / div) * 10) / 10;
  return `${v < 0 ? "-" : ""}$${n.toString()}${suffix}`;
}

/**
 * Two locked axes: dollars on the left for the portfolio's value, percent on the right for the
 * benchmarks' own returns. The starting value sits at 0%, so with no deposits or withdrawals the
 * portfolio line reads on both axes; benchmarks are drawn as the start value grown at their return.
 */
export function ValueChart({ points, benchmarks }: { points: ChartPoint[]; benchmarks: string[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = useMemo(() => benchmarks.filter((id) => points.some((p) => typeof p.benches[id] === "number")), [benchmarks, points]);

  const geo = useMemo(() => {
    const base = points[0]?.value || 1;
    const benchValue = (r: number | null | undefined) => (typeof r === "number" ? base * (1 + r) : null);
    const values = [...points.map((p) => p.value), ...points.flatMap((p) => shown.flatMap((id) => benchValue(p.benches[id]) ?? []))];
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
    const ticks = niceTicks(lo - pad, hi + pad);
    const min = Math.min(lo - pad, ticks[0]);
    const max = Math.max(hi + pad, ticks[ticks.length - 1]);
    // Right axis: round percentages inside the same range.
    const pctTicks = base > 0 ? niceTicks(min / base - 1, max / base - 1).filter((t) => base * (1 + t) >= min && base * (1 + t) <= max) : [];
    const x = (i: number) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * W);
    const y = (v: number) => H - ((v - min) / (max - min)) * H;
    const line = (get: (p: ChartPoint) => number | null) =>
      points
        .map((p, i) => {
          const v = get(p);
          return typeof v === "number" ? `${x(i).toFixed(1)},${y(v).toFixed(1)}` : null;
        })
        .reduce<string>((d, xy, i, all) => (xy === null ? d : `${d}${i && all[i - 1] !== null ? "L" : "M"}${xy}`), "");
    return {
      ticks,
      pctTicks: pctTicks.map((t) => ({ t, top: (y(base * (1 + t)) / H) * 100 })),
      x,
      y,
      path: line((p) => p.value),
      benchPaths: shown.map((id) => ({ id, d: line((p) => benchValue(p.benches[id])) })),
    };
  }, [points, shown]);

  if (points.length < 2) {
    return <p className="text-muted-foreground py-12 text-center text-sm">Not enough history to chart yet.</p>;
  }

  const active = hover === null ? null : points[hover];
  const leftPct = hover === null ? 0 : (geo.x(hover) / W) * 100;

  return (
    <div className="flex flex-col gap-2">
      <div className="text-muted-foreground flex flex-wrap justify-end gap-4 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded" style={{ background: "var(--viz-6)" }} />
          Portfolio
        </span>
        {shown.map((id) => (
          <span key={id} className="flex items-center gap-1.5">
            <svg width="16" height="2" aria-hidden>
              <line x1="0" y1="1" x2="16" y2="1" stroke={BENCH_STYLE[id]?.color} strokeWidth="1.5" strokeDasharray={BENCH_STYLE[id]?.dash} />
            </svg>
            {benchShort(id)}
          </span>
        ))}
      </div>
      <div className="relative mr-12 ml-14 h-60">
        {geo.ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-border/60" style={{ top: `${(geo.y(t) / H) * 100}%` }}>
            <span className="text-muted-foreground absolute -left-14 w-12 -translate-y-1/2 text-right text-xs tabular-nums">
              <Private mask="$•••">{compact(t)}</Private>
            </span>
          </div>
        ))}
        {geo.pctTicks.map(({ t, top }) => (
          <div key={t} className="absolute -right-12 w-12" style={{ top: `${top}%` }}>
            <span className={`absolute left-0 w-3 border-t ${Math.abs(t) < 1e-9 ? "border-foreground/50" : "border-border"}`} />
            <span className="text-muted-foreground absolute left-4 -translate-y-1/2 text-xs tabular-nums">{pctLabel(t)}</span>
          </div>
        ))}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          role="img"
          aria-label={`Portfolio value and returns from ${dateLabel(points[0].date)} to ${dateLabel(points[points.length - 1].date)}`}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
            setHover(Math.round(ratio * (points.length - 1)));
          }}
          onPointerLeave={() => setHover(null)}
        >
          {geo.benchPaths.map(({ id, d }) => (
            <path
              key={id}
              d={d}
              fill="none"
              stroke={BENCH_STYLE[id]?.color ?? "var(--muted-foreground)"}
              strokeWidth={1.5}
              strokeDasharray={BENCH_STYLE[id]?.dash}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={geo.path} fill="none" stroke="var(--viz-6)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {active && hover !== null && (
            <line x1={geo.x(hover)} x2={geo.x(hover)} y1={0} y2={H} stroke="var(--muted-foreground)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {active && hover !== null && (
          <>
            <div
              className="bg-background pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              style={{ left: `${leftPct}%`, top: `${(geo.y(active.value) / H) * 100}%`, borderColor: "var(--viz-6)" }}
            />
            <div
              className="bg-popover text-popover-foreground pointer-events-none absolute top-0 z-10 rounded-md border px-2.5 py-1.5 text-xs shadow-sm"
              style={leftPct > 60 ? { right: `${100 - leftPct + 1}%` } : { left: `${leftPct + 1}%` }}
            >
              <div className="text-muted-foreground">{dateLabel(active.date)}</div>
              <div className="flex justify-between gap-4">
                <span>Portfolio</span>
                <span className="font-medium tabular-nums">
                  <Private>{formatCurrency(active.value)}</Private> · {pct1(active.portfolio, true)}
                </span>
              </div>
              {shown.map((id) =>
                typeof active.benches[id] === "number" ? (
                  <div key={id} className="flex justify-between gap-4">
                    <span className="text-muted-foreground">{benchShort(id)}</span>
                    <span className="tabular-nums">{pct1(active.benches[id] as number, true)}</span>
                  </div>
                ) : null,
              )}
              {active.estimated && <div className="text-muted-foreground">Estimated</div>}
            </div>
          </>
        )}
      </div>
      <div className="text-muted-foreground mr-12 ml-14 flex justify-between text-xs">
        <span>{dateLabel(points[0].date)}</span>
        <span>{dateLabel(points[points.length - 1].date)}</span>
      </div>
    </div>
  );
}
