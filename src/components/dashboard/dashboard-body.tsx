import type { ReactNode } from "react";

import { AllocationTreemap } from "@/components/dashboard/allocation-treemap";
import { EquityStyleCard, RegionExposureCard, SectorExposureCard, TopExposuresCard } from "@/components/dashboard/look-through-cards";
import { LongShort } from "@/components/dashboard/long-short";
import { ReturnHero } from "@/components/dashboard/return-hero";
import { RiskPanel } from "@/components/dashboard/risk-panel";
import { ValueChart } from "@/components/dashboard/value-chart";
import { GuardrailChips } from "@/components/dashboard/insights/guardrail-chips";
import { InsightNote } from "@/components/dashboard/insights/insight-note";
import { PortfolioReadCard } from "@/components/dashboard/insights/portfolio-read-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ExposureSummary } from "@/lib/allocation/exposure";
import type { DashboardReturns } from "@/lib/dashboard/compute";
import { CHART_BENCHMARKS, type Performance } from "@/lib/dashboard/performance";
import type { InsightView } from "@/lib/insights/refresh";
import type { LookThrough } from "@/lib/lookthrough/compute";
import { CLASS_LABEL, type ClassKey } from "@/lib/allocation/taxonomy";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { Private } from "@/components/privacy/private";

const asOf = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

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
  insight,
  insightPortfolio = null,
}: {
  /** The AI portfolio read; absent (demo screens) or "off" renders nothing extra. */
  insight?: InsightView;
  insightPortfolio?: string | null;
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
      {insight && <PortfolioReadCard view={insight} portfolio={insightPortfolio} />}
      <PerformanceSection perf={perf} latest={latest} totalValue={totalValue} insight={insight} />
      <ExposureSection exposure={exposure} lookThrough={lookThrough} totalValue={totalValue} insight={insight} />
    </div>
  );
}

type SectionProps = { totalValue: number; insight?: InsightView };

/** Return hero and value chart, then the risk card. Exported for the demo screens. */
export function PerformanceSection({ perf, latest, totalValue, insight }: SectionProps & { perf: Performance; latest: DashboardReturns["latest"] }) {
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <ReturnHero perf={perf} />
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Value over time</CardTitle>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <Private className="text-2xl font-semibold tabular-nums">{formatCurrency(totalValue)}</Private>
              {latest && <span className="text-muted-foreground text-xs">as of {asOf(latest.date)}</span>}
              {latest && latest.change !== 0 && (
                <span className={cn("text-xs tabular-nums", latest.change > 0 ? "text-gain" : "text-loss")}>
                  <Private>
                    {latest.change > 0 ? "+" : "−"}
                    {formatCurrency(Math.abs(latest.change))}
                  </Private>
                  {latest.changePct !== null && ` (${formatPercent(latest.changePct)})`} on the day
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <ValueChart points={perf.chart} benchmarks={CHART_BENCHMARKS} />
          </CardContent>
        </Card>
      </div>

      <RiskPanel
        rows={perf.risk}
        riskFreeAvg={perf.riskFreeAvg}
        start={perf.start}
        end={perf.end}
        estimated={perf.estimated}
        footer={
          insight && (
            <div className="mt-4 flex flex-col gap-2">
              <GuardrailChips view={insight} kinds={["volatility", "beta"]} />
              <InsightNote view={insight} text={(c) => c.riskNote} />
            </div>
          )
        }
      />
    </>
  );
}

/** The exposure views (they ignore the period), in two columns. Exported for the demo screens. */
export function ExposureSection({
  exposure,
  lookThrough,
  totalValue,
  insight,
}: SectionProps & { exposure: ExposureSummary; lookThrough: LookThrough }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-5">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
        <Card>
          <CardHeader>
            <CardTitle>Asset allocation</CardTitle>
            <CardDescription>
              What your holdings move with, as a share of total value (<Private>{formatCurrency(totalValue)}</Private>). Hover over a tile to see its holdings.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <GuardrailChips view={insight} kinds={["class", "holding", "sector"]} />
            <AllocationTreemap exposure={exposure} />
            <LongShort exposure={exposure} />
            <InsightNote view={insight} text={(c) => c.allocationNote} />
            {insight?.content && insight.content.allocation.length > 0 && (
              <details className="text-sm">
                <summary className="text-muted-foreground cursor-pointer text-xs">Notes by asset class</summary>
                <dl className="mt-2 flex flex-col gap-2">
                  {insight.content.allocation.map((a) => (
                    <div key={a.classKey}>
                      <dt className="font-medium">{CLASS_LABEL[a.classKey as ClassKey] ?? a.classKey}</dt>
                      <dd className="text-muted-foreground">{a.note}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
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
  );
}
