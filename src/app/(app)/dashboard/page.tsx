import type { Metadata } from "next";
import { Suspense } from "react";

import { AllocationTreemap } from "@/components/dashboard/allocation-treemap";
import { LongShort } from "@/components/dashboard/long-short";
import { LookThroughGrid } from "@/components/dashboard/look-through-grid";
import { Banners } from "@/components/dashboard/banners";
import { ReturnsTable } from "@/components/dashboard/returns-table";
import { ValueChart } from "@/components/dashboard/value-chart";
import { EmptyState } from "@/components/empty-state";
import { DashboardSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";
import { SegmentedLinks } from "@/components/segmented-links";
import { SetupNotice } from "@/components/setup-notice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_RANGES, chartPoints, type ChartRange } from "@/lib/dashboard/compute";
import { loadDashboard } from "@/lib/dashboard/load";
import { parsePortfolioId } from "@/lib/portfolios/portfolios";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

type Search = { portfolio?: string; range?: string };

function hrefWith(current: Search, patch: Search): string {
  const params = new URLSearchParams();
  const next = { ...current, ...patch };
  if (next.portfolio) params.set("portfolio", next.portfolio);
  if (next.range && next.range !== "ytd") params.set("range", next.range);
  const qs = params.toString();
  return qs ? `/dashboard?${qs}` : "/dashboard";
}

async function Dashboard({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const range: ChartRange = CHART_RANGES.some((r) => r.id === search.range) ? (search.range as ChartRange) : "ytd";
  const supabase = await createClient();
  const portfolio = parsePortfolioId(search.portfolio ?? "");
  const portfolioId = portfolio.ok ? portfolio.value : null;
  const data = await loadDashboard(supabase, portfolioId);
  if (!data.accountCount && !portfolioId) return <EmptyState />;

  const { latest, ytd } = data.returns;
  const chart = chartPoints(data.points, range, data.today).map((p) => ({ date: p.date, value: p.value, estimated: p.estimated }));
  const estimated = !!(ytd?.estimated || data.returns.sinceStart?.estimated);

  return (
    <div className="flex flex-col gap-6">
      {data.portfolios.length > 0 && (
        <SegmentedLinks
          label="Portfolio"
          options={[
            { href: hrefWith(search, { portfolio: undefined }), label: "All", active: !portfolioId },
            ...data.portfolios.map((p) => ({ href: hrefWith(search, { portfolio: p.id }), label: p.name, active: portfolioId === p.id })),
          ]}
        />
      )}

      <Banners
        connectionErrors={data.connectionErrors}
        flowsNeedingReview={data.flowsNeedingReview}
        unpricedFlows={data.unpricedFlows}
        estimated={estimated}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Total value</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{formatCurrency(data.totalValue)}</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">{latest ? `As of ${latest.date}` : "No values yet"}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Change since previous day</CardDescription>
            <CardTitle className={cn("text-2xl tabular-nums", latest && latest.change > 0 && "text-gain", latest && latest.change < 0 && "text-loss")}>
              {latest ? formatCurrency(latest.change) : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs tabular-nums">
            {latest?.changePct != null ? formatPercent(latest.changePct) : "Excludes deposits and withdrawals"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>YTD return</CardDescription>
            <CardTitle className={cn("text-2xl tabular-nums", ytd && !ytd.incomplete && ytd.twr > 0 && "text-gain", ytd && !ytd.incomplete && ytd.twr < 0 && "text-loss")}>
              {!ytd ? "—" : ytd.incomplete ? "Needs a value" : formatPercent(ytd.twr)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs tabular-nums">
            {ytd && !ytd.incomplete ? `${formatCurrency(ytd.dollarGain)} gain after flows` : "Time-weighted"}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle>Portfolio value</CardTitle>
          <SegmentedLinks
            label="Chart range"
            options={CHART_RANGES.map((r) => ({ href: hrefWith(search, { range: r.id }), label: r.label, active: range === r.id }))}
          />
        </CardHeader>
        <CardContent>
          <ValueChart points={chart} />
        </CardContent>
      </Card>

      <Card>
          <CardHeader>
            <CardTitle>Returns vs benchmarks</CardTitle>
            <CardDescription>Time-weighted, net of deposits and withdrawals. Benchmarks use adjusted closes.</CardDescription>
          </CardHeader>
          <CardContent>
            <ReturnsTable returns={data.returns} benchmarks={data.benchmarks} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Asset allocation</CardTitle>
            <CardDescription>What your holdings move with, as a share of total value. Select a tile to see its holdings.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <AllocationTreemap exposure={data.exposure} />
            <LongShort exposure={data.exposure} />
          </CardContent>
        </Card>
        <LookThroughGrid lt={data.lookThrough} totalValue={data.totalValue} />
    </div>
  );
}

export default function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your accounts." />
      <SetupNotice />
      {isSupabaseConfigured ? (
        <Suspense fallback={<DashboardSkeleton />}>
          <Dashboard searchParams={searchParams} />
        </Suspense>
      ) : (
        <EmptyState />
      )}
    </>
  );
}
