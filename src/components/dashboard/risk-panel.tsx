"use client";

import { ChartScatter } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RiskRow } from "@/lib/dashboard/performance";
import type { RiskStats } from "@/lib/performance/risk";
import { cn } from "@/lib/utils";

import { benchShort, dateRange, pct1 } from "./perf-format";

type Chartable = "sharpe" | "sortino" | "volatility";

type Metric = {
  id: string;
  label: string;
  value: (s: RiskStats) => number | null;
  format: (v: number) => string;
  chart?: Chartable;
};

const ratio = (v: number) => (v < 0 ? `−${Math.abs(v).toFixed(2)}` : v.toFixed(2));

function metrics(annualised: boolean): Metric[] {
  return [
    { id: "return", label: annualised ? "Annualized return" : "Return (period)", value: (s) => s.periodReturn, format: (v) => pct1(v) },
    { id: "volatility", label: "Standard deviation", value: (s) => s.volatility, format: (v) => pct1(v), chart: "volatility" },
    { id: "sharpe", label: "Sharpe ratio", value: (s) => s.sharpe, format: ratio, chart: "sharpe" },
    { id: "sortino", label: "Sortino ratio", value: (s) => s.sortino, format: ratio, chart: "sortino" },
    { id: "drawdown", label: "Max drawdown", value: (s) => s.maxDrawdown, format: (v) => pct1(v) },
    { id: "beta", label: "Beta", value: (s) => s.beta, format: (v) => v.toFixed(2) },
    { id: "alpha", label: "Alpha", value: (s) => s.alpha, format: (v) => pct1(v) },
  ];
}

const CHART_COPY: Record<Chartable, { title: string; caption: string; x: string }> = {
  sharpe: {
    title: "Sharpe ratio",
    caption: "Return against volatility. Points higher and further left earned more for the risk taken.",
    x: "Standard deviation (annualized)",
  },
  sortino: {
    title: "Sortino ratio",
    caption: "Return against downside deviation: only the swings below the risk-free rate count as risk.",
    x: "Downside deviation (annualized)",
  },
  volatility: {
    title: "Standard deviation",
    caption: "How much returns swing, against the return they earned.",
    x: "Standard deviation (annualized)",
  },
};

export function RiskPanel({
  rows,
  riskFreeAvg,
  start,
  end,
  estimated,
  footer,
}: {
  footer?: ReactNode;
  rows: RiskRow[];
  riskFreeAvg: number | null;
  start: string | null;
  end: string | null;
  estimated: boolean;
}) {
  const [selected, setSelected] = useState<Chartable>("sharpe");
  const annualised = rows[0]?.stats?.annualised ?? false;
  const list = metrics(annualised);
  const enough = rows[0]?.stats?.volatility !== null && rows[0]?.stats?.volatility !== undefined;
  const days = start && end ? Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) : 0;
  // Compare like with like: a period return against the risk-free return for the same period.
  const rfLine = riskFreeAvg === null ? null : annualised ? riskFreeAvg : riskFreeAvg * (days / 365);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Risk vs benchmarks</CardTitle>
        <CardDescription>
          From daily returns{start && end ? `, ${dateRange(start, end)}` : ""}.
          {riskFreeAvg !== null && ` Risk-free rate ${pct1(riskFreeAvg)} (3-month T-bill).`}
          {estimated && " Includes estimated history."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground text-xs">
                  <th className="py-2 pr-3 text-left font-normal">Metric</th>
                  {rows.map((r) => (
                    <th
                      key={r.id}
                      className={cn("px-2 py-2 text-right font-normal whitespace-nowrap", r.id === "portfolio" && "text-foreground font-medium")}
                      style={r.id === "portfolio" ? { background: "var(--viz-1)" } : undefined}
                    >
                      {benchShort(r.id)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((m) => {
                  const active = m.chart === selected;
                  return (
                    <tr key={m.id} className={cn("border-t", active && "bg-muted/50")}>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {m.chart ? (
                          <button
                            type="button"
                            onClick={() => setSelected(m.chart!)}
                            aria-pressed={active}
                            className={cn("flex items-center gap-1.5 underline-offset-4 hover:underline", active ? "font-medium" : "text-foreground")}
                          >
                            <ChartScatter className="text-muted-foreground size-3.5" aria-hidden />
                            {m.label}
                          </button>
                        ) : (
                          <span className="text-muted-foreground pl-5">{m.label}</span>
                        )}
                      </td>
                      {rows.map((r) => {
                        const v = r.stats ? m.value(r.stats) : null;
                        return (
                          <td
                            key={r.id}
                            className={cn("px-2 py-2 text-right tabular-nums", r.id === "portfolio" && "font-medium")}
                            style={r.id === "portfolio" ? { background: "var(--viz-1)" } : undefined}
                          >
                            {v === null || !Number.isFinite(v) ? "—" : m.format(v)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-muted-foreground text-xs">
            {enough
              ? "Select Sharpe, Sortino or Standard deviation to chart it. Beta and Alpha are measured against the S&P 500 alone, so they aren't charted."
              : "Not enough history for risk figures yet. They appear after 20 days of returns in the period."}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-3 border-t pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
          <RiskScatter rows={rows} metric={selected} rfLine={rfLine} annualised={annualised} enough={enough} />
        </div>
      {footer}
      </CardContent>
    </Card>
  );
}

const W = 520;
const H = 300;
const PAD = { l: 52, r: 16, t: 16, b: 40 };

function RiskScatter({
  rows,
  metric,
  rfLine,
  annualised,
  enough,
}: {
  rows: RiskRow[];
  metric: Chartable;
  rfLine: number | null;
  annualised: boolean;
  enough: boolean;
}) {
  const copy = CHART_COPY[metric];
  const pts = rows.flatMap((r) => {
    const s = r.stats;
    const x = s ? (metric === "sortino" ? s.downsideDeviation : s.volatility) : null;
    const value = s ? (metric === "volatility" ? s.volatility : s[metric]) : null;
    return s && x !== null && Number.isFinite(x) ? [{ id: r.id, label: benchShort(r.id), x, y: s.periodReturn, value }] : [];
  });

  const ys = [...pts.map((p) => p.y), ...(rfLine !== null ? [rfLine] : []), 0];
  const yLo = Math.min(...ys);
  const yHi = Math.max(...ys);
  const yPad = (yHi - yLo || 0.1) * 0.15;
  const y0 = yLo - yPad;
  const y1 = yHi + yPad;
  const xHi = Math.max(...pts.map((p) => p.x), 0.01) * 1.2;
  const sx = (v: number) => PAD.l + (v / xHi) * (W - PAD.l - PAD.r);
  const sy = (v: number) => PAD.t + (1 - (v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const yTicks = [y0, (y0 + y1) / 2, y1];
  const xTicks = [0, xHi / 2, xHi];

  // Keep direct labels at least one line apart when points sit close together.
  const labelYs = new Map<string, number>();
  let lastY = -Infinity;
  for (const p of [...pts].sort((a, b) => sy(a.y) - sy(b.y))) {
    const y = Math.max(sy(p.y), lastY + 14);
    labelYs.set(p.id, y);
    lastY = y;
  }

  const port = pts.find((p) => p.id === "portfolio");
  const spy = pts.find((p) => p.id === "SPY");
  const fmt = (v: number | null) => (v === null ? "—" : metric === "volatility" ? pct1(v) : v.toFixed(2));
  const takeaway =
    port && spy
      ? metric === "volatility"
        ? `Your portfolio swings ${pct1(port.x)} a year, against ${pct1(spy.x)} for the S&P 500.`
        : `Your portfolio's ${copy.title} is ${fmt(port.value)}, against ${fmt(spy.value)} for the S&P 500.`
      : null;

  return (
    <>
      <div className="flex flex-row items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">{copy.title}</h3>
          <p className="text-muted-foreground text-xs">{copy.caption}</p>
        </div>
        <div className="text-muted-foreground flex shrink-0 gap-3 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: "var(--viz-6)" }} />
            Portfolio
          </span>
          <span className="flex items-center gap-1.5">
            <span className="bg-muted-foreground/60 size-2.5 rounded-full" />
            Benchmarks
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {!enough || pts.length === 0 ? (
          <p className="text-muted-foreground py-16 text-center text-sm">Not enough history to chart risk yet.</p>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full"
            role="img"
            aria-label={`${copy.title}: return against risk for the portfolio and benchmarks`}
          >
            {yTicks.map((t) => (
              <g key={`y${t}`}>
                <line x1={PAD.l} x2={W - PAD.r} y1={sy(t)} y2={sy(t)} stroke="var(--border)" />
                <text x={PAD.l - 6} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--muted-foreground)">
                  {pct1(t)}
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={`x${t}`} x={sx(t)} y={H - PAD.b + 16} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">
                {pct1(t)}
              </text>
            ))}
            <text x={PAD.l + (W - PAD.l - PAD.r) / 2} y={H - 4} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">
              {copy.x}
            </text>
            <text
              transform={`translate(12 ${PAD.t + (H - PAD.t - PAD.b) / 2}) rotate(-90)`}
              textAnchor="middle"
              fontSize={11}
              fill="var(--muted-foreground)"
            >
              {annualised ? "Annualized return" : "Return (period)"}
            </text>
            {rfLine !== null && (
              <g>
                <line x1={PAD.l} x2={W - PAD.r} y1={sy(rfLine)} y2={sy(rfLine)} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
                <text x={W - PAD.r} y={sy(rfLine) - 5} textAnchor="end" fontSize={11} fill="var(--muted-foreground)">
                  Risk-free {pct1(rfLine)}
                </text>
              </g>
            )}
            {pts
              .slice()
              .sort((a) => (a.id === "portfolio" ? 1 : -1))
              .map((p) => {
                const labelY = labelYs.get(p.id) ?? sy(p.y);
                const isPort = p.id === "portfolio";
                const right = sx(p.x) > W - 140;
                return (
                  <g key={p.id}>
                    <title>{`${p.label}: return ${pct1(p.y)}, ${copy.title} ${fmt(p.value)}`}</title>
                    <circle
                      cx={sx(p.x)}
                      cy={sy(p.y)}
                      r={isPort ? 7 : 5.5}
                      fill={isPort ? "var(--viz-6)" : "var(--muted-foreground)"}
                      fillOpacity={isPort ? 1 : 0.6}
                      stroke="var(--card)"
                      strokeWidth={2}
                    />
                    <text
                      x={sx(p.x) + (right ? -10 : 10)}
                      y={labelY}
                      dy="0.32em"
                      textAnchor={right ? "end" : "start"}
                      fontSize={11}
                      fontWeight={isPort ? 600 : 400}
                      fill="var(--foreground)"
                    >
                      {p.label} · {fmt(p.value)}
                    </text>
                  </g>
                );
              })}
          </svg>
        )}
        {enough && takeaway && <p className="text-muted-foreground text-xs">{takeaway}</p>}
      </div>
    </>
  );
}
