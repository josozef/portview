import type { ReactNode } from "react";

import { AllocationTreemap } from "@/components/dashboard/allocation-treemap";
import { EquityStyleCard, RegionExposureCard, SectorExposureCard, TopExposuresCard } from "@/components/dashboard/look-through-cards";
import { LongShort } from "@/components/dashboard/long-short";
import { ReturnHero } from "@/components/dashboard/return-hero";
import { RiskPanel } from "@/components/dashboard/risk-panel";
import { ValueChart } from "@/components/dashboard/value-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ExposureSummary } from "@/lib/allocation/exposure";
import type { DashboardReturns } from "@/lib/dashboard/compute";
import type { Performance } from "@/lib/dashboard/performance";
import type { LookThrough } from "@/lib/lookthrough/compute";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

import { benchShort } from "./perf-format";

const asOf = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * The dashboard below its controls, in the order of Joe's design: return hero and value chart,
 * one risk card (table beside the risk/return chart), then the exposure views (which ignore the period)
 * in two columns: allocation and sectors, then equity style, top exposures and regions.
 */
export function DashboardBody({
  perf,
  latest,
  totalValue,
  exposure,
  lookThrough,
  banners,
}: {
  perf: Performance;
  latest: DashboardReturns["latest"];
  totalValue: number;
  exposure: ExposureSummary;
  lookThrough: LookThrough;
  banners?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {banners}
      <div className="grid gap-4 lg:grid-cols-3">
        <ReturnHero perf={perf} />
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Value over time</CardTitle>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-semibold tabular-nums">{formatCurrency(totalValue)}</span>
              {latest && <span className="text-muted-foreground text-xs">as of {asOf(latest.date)}</span>}
              {latest && latest.change !== 0 && (
                <span className={cn("text-xs tabular-nums", latest.change > 0 ? "text-gain" : "text-loss")}>
                  {latest.change > 0 ? "+" : "−"}
                  {formatCurrency(Math.abs(latest.change))}
                  {latest.changePct !== null && ` (${formatPercent(latest.changePct)})`} on the day
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <ValueChart points={perf.chart} benchLabel={benchShort(perf.benchmark.id)} />
          </CardContent>
        </Card>
      </div>

      <RiskPanel rows={perf.risk} riskFreeAvg={perf.riskFreeAvg} start={perf.start} end={perf.end} estimated={perf.estimated} />

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>Asset allocation</CardTitle>
              <CardDescription>
                What your holdings move with, as a share of total value ({formatCurrency(totalValue)}). Select a tile to see its holdings.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <AllocationTreemap exposure={exposure} />
              <LongShort exposure={exposure} />
            </CardContent>
          </Card>
          <SectorExposureCard lt={lookThrough} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <EquityStyleCard lt={lookThrough} totalValue={totalValue} />
          <TopExposuresCard lt={lookThrough} totalValue={totalValue} />
          <RegionExposureCard lt={lookThrough} />
        </div>
      </div>
    </div>
  );
}
