import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { LookThrough } from "@/lib/lookthrough/compute";
import { rampStep } from "@/lib/charts/ramp";
import { Private } from "@/components/privacy/private";
import { formatCurrency } from "@/lib/utils";

import { Treemap } from "./treemap";

const pct = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pts = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)} pts`;
const dateLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function CoverageNote({ lt }: { lt: LookThrough }) {
  if (lt.coverage >= 0.995 && lt.refreshedAt === null) return null;
  const parts = [];
  if (lt.coverage < 0.995) parts.push(`Covers ${pct.format(lt.coverage)} of equity holdings; the rest shows as Unclassified.`);
  if (lt.refreshedAt) parts.push(`Fund data refreshed ${dateLabel(lt.refreshedAt)}.`);
  return <p className="text-muted-foreground text-xs">{parts.join(" ")}</p>;
}

function Empty() {
  return <p className="text-muted-foreground text-sm">No stock or equity fund holdings yet, or their data hasn&apos;t loaded. It refreshes nightly.</p>;
}

const SIZE_ROWS = [
  { key: "large", label: "Large" },
  { key: "mid", label: "Mid" },
  { key: "small", label: "Small" },
] as const;
const STYLE_COLS = [
  { key: "value", label: "Value" },
  { key: "blend", label: "Blend" },
  { key: "growth", label: "Growth" },
] as const;

/**
 * Equity style box: company size by value / blend / growth, as shares of equity. Falls back to
 * size alone until style data has loaded.
 */
export function EquityStyleCard({ lt, totalValue }: { lt: LookThrough; totalValue: number }) {
  const grid = lt.style;
  const cells = grid ? SIZE_ROWS.flatMap((r) => STYLE_COLS.map((c) => grid[r.key][c.key])) : [];
  const max = grid ? Math.max(...cells, 0) : Math.max(lt.size.large, lt.size.mid, lt.size.small, 0);
  const noStyle = grid ? SIZE_ROWS.reduce((sum, r) => sum + grid[r.key].unclassified, 0) + lt.size.unclassified : 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Equity style</CardTitle>
        <CardDescription>
          Share of equity holdings{totalValue > 0 && lt.equityTotal > 0 ? ` (${pct.format(lt.equityTotal / totalValue)} of portfolio)` : ""}, by company size
          {grid ? " and style" : ""}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {lt.equityTotal > 0 ? (
          grid ? (
            <>
              <div className="grid grid-cols-[3.25rem_repeat(3,1fr)_3rem] gap-1">
                {SIZE_ROWS.map((r) => (
                  <div key={r.key} className="contents">
                    <span className="text-muted-foreground self-center text-xs">{r.label}</span>
                    {STYLE_COLS.map((c) => {
                      const v = grid[r.key][c.key];
                      const shade = rampStep(v, max);
                      return (
                        <div
                          key={c.key}
                          className="flex aspect-[4/3] items-center justify-center rounded text-[13px] font-semibold tabular-nums"
                          style={{ background: shade.bg, color: shade.fg }}
                          title={`${r.label} ${c.label.toLowerCase()}: ${pct.format(v)} of equities`}
                        >
                          {v >= 0.0005 ? pct.format(v) : ""}
                        </div>
                      );
                    })}
                    <span className="text-muted-foreground self-center text-right text-xs tabular-nums">{pct.format(lt.size[r.key])}</span>
                  </div>
                ))}
                <span />
                {STYLE_COLS.map((c) => (
                  <span key={c.key} className="text-muted-foreground text-center text-xs">
                    {c.label}
                  </span>
                ))}
                <span />
              </div>
              <p className="text-muted-foreground text-xs">
                Large is $10B and up, mid $2–10B, small under $2B. Style ranks each stock&apos;s valuation (earnings, book, sales and dividend
                yields) against its growth (revenue and earnings), compared with the S&amp;P 500&apos;s stocks; funds count through their US
                holdings.{noStyle > 0.005 && ` ${pct.format(noStyle)} has no style data (often non-US holdings).`}
              </p>
            </>
          ) : (
            <>
              <div className="grid grid-cols-[3.25rem_1fr] gap-1">
                {SIZE_ROWS.map((r) => {
                  const v = lt.size[r.key];
                  const shade = rampStep(v, max);
                  return (
                    <div key={r.key} className="contents">
                      <span className="text-muted-foreground self-center text-xs">{r.label}</span>
                      <div
                        className="flex h-14 items-center justify-center rounded text-[13px] font-semibold tabular-nums"
                        style={{ background: shade.bg, color: shade.fg }}
                        title={`${r.label} cap: ${pct.format(v)} of equities`}
                      >
                        {pct.format(v)}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-muted-foreground text-xs">
                Large is $10B and up, mid $2–10B, small under $2B.{lt.size.unclassified > 0.005 && ` ${pct.format(lt.size.unclassified)} has no size data.`} Value
                and growth columns appear once style data has loaded (it refreshes nightly).
              </p>
            </>
          )
        ) : (
          <Empty />
        )}
      </CardContent>
    </Card>
  );
}

export function SectorExposureCard({ lt }: { lt: LookThrough }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sector exposure</CardTitle>
        <CardDescription>Share of equity holdings, looking inside funds{lt.benchmarkAvailable ? ", with over/underweight vs the S&P 500" : ""}.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {lt.sectors.length ? (
          <>
            <Treemap
              items={lt.sectors.map((s) => ({
                key: s.key,
                label: s.key,
                value: s.value,
                primary: pct.format(s.pct),
                secondary: s.vsBenchmark === null ? undefined : `${pts(s.vsBenchmark)} vs S&P`,
                title: `${s.key}: ${pct.format(s.pct)} · ${formatCurrency(s.value)}${s.vsBenchmark === null ? "" : ` · ${pts(s.vsBenchmark)} vs S&P 500`}`,
                privateTitle: `${s.key}: ${pct.format(s.pct)}${s.vsBenchmark === null ? "" : ` · ${pts(s.vsBenchmark)} vs S&P 500`}`,
                details: [
                  { label: "Share of equities", value: pct.format(s.pct) },
                  { label: "Value", value: formatCurrency(s.value), private: true },
                  ...(s.vsBenchmark === null
                    ? []
                    : [{ label: "vs S&P 500", value: pts(s.vsBenchmark), tone: s.vsBenchmark > 0.0005 ? ("gain" as const) : s.vsBenchmark < -0.0005 ? ("loss" as const) : undefined }]),
                ],
              }))}
            />
            <CoverageNote lt={lt} />
          </>
        ) : (
          <Empty />
        )}
      </CardContent>
    </Card>
  );
}

export function RegionExposureCard({ lt }: { lt: LookThrough }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Regional exposure</CardTitle>
        <CardDescription>Share of equity holdings, by where companies are based.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {lt.regions.length ? (
          <>
            <Treemap
              height={280}
              items={lt.regions.map((r) => ({
                key: r.key,
                label: r.key,
                value: r.value,
                primary: pct.format(r.pct),
                title: `${r.key}: ${pct.format(r.pct)} · ${formatCurrency(r.value)}`,
                privateTitle: `${r.key}: ${pct.format(r.pct)}`,
                details: [
                  { label: "Share of equities", value: pct.format(r.pct) },
                  { label: "Value", value: formatCurrency(r.value), private: true },
                ],
              }))}
            />
            <CoverageNote lt={lt} />
          </>
        ) : (
          <Empty />
        )}
      </CardContent>
    </Card>
  );
}

export function TopExposuresCard({ lt, totalValue }: { lt: LookThrough; totalValue: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Top exposures</CardTitle>
        <CardDescription>Your largest single companies, adding direct holdings to what your funds own. Share of total value.</CardDescription>
      </CardHeader>
      <CardContent>
        {lt.top.length ? (
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-xs">
              <tr>
                <th className="pb-2 text-left font-normal">Company</th>
                <th className="pb-2 pl-3 text-right font-normal">Share</th>
                <th className="pb-2 pl-3 text-right font-normal">Value</th>
                <th className="pb-2 pl-4 text-left font-normal">Through</th>
              </tr>
            </thead>
            <tbody>
              {lt.top.map((t) => (
                <tr key={t.symbol} className="border-t">
                  <td className="py-1.5">
                    <div className="font-medium">{t.symbol}</div>
                    {t.name && <div className="text-muted-foreground text-xs">{t.name}</div>}
                  </td>
                  <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">{pct.format(totalValue > 0 ? t.value / totalValue : 0)}</td>
                  <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">
                    <Private>{formatCurrency(t.value)}</Private>
                  </td>
                  <td className="text-muted-foreground py-1.5 pl-4">{t.via.map((v) => (v === "direct" ? "Direct" : v)).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty />
        )}
      </CardContent>
    </Card>
  );
}
