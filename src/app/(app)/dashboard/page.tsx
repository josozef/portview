import type { Metadata } from "next";
import { Suspense } from "react";

import { Banners } from "@/components/dashboard/banners";
import { DashboardBody } from "@/components/dashboard/dashboard-body";
import { PeriodControls } from "@/components/dashboard/period-controls";
import { EmptyState } from "@/components/empty-state";
import { DashboardSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";
import { SegmentedLinks } from "@/components/segmented-links";
import { SetupNotice } from "@/components/setup-notice";
import { availablePeriods, buildPerformance, parseBenchmark, parsePeriod } from "@/lib/dashboard/performance";
import { loadDashboard } from "@/lib/dashboard/load";
import { insightInputFromDashboard, insightScope } from "@/lib/insights/dashboard-input";
import { loadInsight, type InsightView } from "@/lib/insights/refresh";
import { parsePortfolioId } from "@/lib/portfolios/portfolios";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

/** The AI portfolio read rebuilds in after(), which shares this limit (seconds). */
export const maxDuration = 300;

type Search = { portfolio?: string; range?: string; vs?: string };

function hrefWith(current: Search, patch: Search): string {
  const params = new URLSearchParams();
  const next = { ...current, ...patch };
  if (next.portfolio) params.set("portfolio", next.portfolio);
  if (next.range && next.range !== "ytd") params.set("range", next.range);
  if (next.vs && next.vs !== "SPY") params.set("vs", next.vs);
  const qs = params.toString();
  return qs ? `/dashboard?${qs}` : "/dashboard";
}

async function Dashboard({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const supabase = await createClient();
  const portfolio = parsePortfolioId(search.portfolio ?? "");
  const portfolioId = portfolio.ok ? portfolio.value : null;
  const data = await loadDashboard(supabase, portfolioId);
  if (!data.accountCount && !portfolioId) return <EmptyState />;

  const periods = availablePeriods(data.points, data.today);
  const period = parsePeriod(search.range, periods);
  const benchmark = parseBenchmark(search.vs);
  const perf = buildPerformance({
    points: data.points,
    prices: data.prices,
    rates: data.riskFree,
    period,
    benchmarkId: benchmark.id,
    today: data.today,
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  let insight: InsightView | undefined;
  if (user) {
    try {
      insight = await loadInsight(supabase, user.id, insightScope(portfolioId), insightInputFromDashboard(data));
    } catch (e) {
      console.error("[insights] could not load the portfolio read", e);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {data.portfolios.length > 0 ? (
          <SegmentedLinks
            label="Portfolio"
            options={[
              { href: hrefWith(search, { portfolio: undefined }), label: "All", active: !portfolioId },
              ...data.portfolios.map((p) => ({ href: hrefWith(search, { portfolio: p.id }), label: p.name, active: portfolioId === p.id })),
            ]}
          />
        ) : (
          <span />
        )}
        <PeriodControls periods={periods} period={period} benchmarkId={benchmark.id} hrefFor={(patch) => hrefWith(search, patch)} />
      </div>
      <DashboardBody
        perf={perf}
        latest={data.returns.latest}
        totalValue={data.totalValue}
        exposure={data.exposure}
        lookThrough={data.lookThrough}
        insight={insight}
        insightPortfolio={portfolioId}
        banners={
          <Banners
            connectionErrors={data.connectionErrors}
            flowsNeedingReview={data.flowsNeedingReview}
            unpricedFlows={data.unpricedFlows}
            estimated={perf.estimated}
          />
        }
      />
    </div>
  );
}

export default function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <>
      <PageHeader title="Dashboard" description="Performance, risk and exposure across your accounts." />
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
