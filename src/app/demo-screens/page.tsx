import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BrandWordmark } from "@/components/brand/brand-wordmark";
import { FlowRow } from "@/components/cash-flows/flow-row";
import { AllocationTreemap } from "@/components/dashboard/allocation-treemap";
import { LookThroughGrid } from "@/components/dashboard/look-through-grid";
import { LongShort } from "@/components/dashboard/long-short";
import { ReturnsTable } from "@/components/dashboard/returns-table";
import { ValueChart } from "@/components/dashboard/value-chart";
import { DividendSummary } from "@/components/holdings/dividend-summary";
import { DividendsTable } from "@/components/holdings/dividends-table";
import { HoldingsTable } from "@/components/holdings/holdings-table";
import { navItems } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/page-header";
import { SegmentedLinks } from "@/components/segmented-links";
import { UrlSelect } from "@/components/url-select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_RANGES } from "@/lib/dashboard/compute";
import {
  DEMO_TODAY,
  demoAccountNames,
  demoBenchmarks,
  demoChartPoints,
  demoExposure,
  demoLookThrough,
  demoDividendRows,
  demoFlowsNeedingReview,
  demoGroupsByAccount,
  demoHoldingRows,
  demoRecentFlows,
  demoReturns,
  demoTotals,
  demoYearTotals,
} from "@/lib/demo/data";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

/**
 * The real app components rendered with made-up data, one `[data-screen]` frame per screen.
 * `scripts/capture-screenshots.mjs` photographs these for the public features page.
 * Development only: production builds return 404.
 */
export const metadata: Metadata = { title: "Demo screens", robots: { index: false } };

const seg = (labels: string[], active: string) => labels.map((label) => ({ href: "#", label, active: label === active }));

function Frame({ screen, active, wide, children }: { screen: string; active: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section data-screen={screen} className="bg-background w-[1280px] overflow-hidden border">
      <header className="border-b">
        <div className="flex h-14 items-center gap-6 px-6">
          <BrandWordmark />
          <nav className="flex flex-1 items-center gap-1">
            {navItems.map(({ href, label, icon: Icon }) => (
              <span
                key={href}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                  label === active ? "bg-accent text-accent-foreground" : "text-muted-foreground",
                )}
              >
                <Icon className="size-4" />
                {label}
              </span>
            ))}
          </nav>
          <Avatar className="size-8">
            <AvatarFallback className="bg-primary text-primary-foreground text-sm font-medium">A</AvatarFallback>
          </Avatar>
        </div>
      </header>
      <div className={cn("mx-auto w-full p-8", wide ? "px-6" : "max-w-6xl")}>{children}</div>
    </section>
  );
}

function DashboardScreen() {
  const { latest, ytd } = demoReturns;
  return (
    <Frame screen="dashboard" active="Dashboard">
      <PageHeader title="Dashboard" description="Overview of your accounts." />
      <div className="flex flex-col gap-6">
        <SegmentedLinks label="Portfolio" options={seg(["All", "Long term", "Active"], "All")} />
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardDescription>Total value</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{formatCurrency(demoTotals.totalValue)}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">As of {DEMO_TODAY}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Change since previous day</CardDescription>
              <CardTitle className="text-gain text-2xl tabular-nums">{formatCurrency(latest!.change)}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs tabular-nums">{formatPercent(latest!.changePct!)}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>YTD return</CardDescription>
              <CardTitle className="text-gain text-2xl tabular-nums">{formatPercent(ytd!.twr)}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs tabular-nums">{formatCurrency(ytd!.dollarGain)} gain after flows</CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle>Portfolio value</CardTitle>
            <SegmentedLinks label="Chart range" options={seg(CHART_RANGES.map((r) => r.label), CHART_RANGES.find((r) => r.id === "ytd")!.label)} />
          </CardHeader>
          <CardContent>
            <ValueChart points={demoChartPoints()} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Returns vs benchmarks</CardTitle>
            <CardDescription>Time-weighted, net of deposits and withdrawals. Benchmarks use adjusted closes.</CardDescription>
          </CardHeader>
          <CardContent>
            <ReturnsTable returns={demoReturns} benchmarks={demoBenchmarks} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Asset allocation</CardTitle>
            <CardDescription>What your holdings move with, as a share of total value. Select a tile to see its holdings.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <AllocationTreemap exposure={demoExposure} />
            <LongShort exposure={demoExposure} />
          </CardContent>
        </Card>
        <LookThroughGrid lt={demoLookThrough} totalValue={demoTotals.totalValue} />
      </div>
    </Frame>
  );
}

function HoldingsToolbar({ view }: { view: string }) {
  return (
    <div className="flex items-center justify-between">
      <p className="text-sm tabular-nums">
        <span className="font-medium">{formatCurrency(demoTotals.totalValue)}</span>
        <span className="text-muted-foreground"> · as of {DEMO_TODAY}</span>
      </p>
      <div className="flex items-center gap-6">
        <UrlSelect label="Account" value="all" options={[{ value: "all", label: "All accounts", href: "#" }]} />
        <UrlSelect label="View" value={view} options={["Detailed", "Dividends"].map((v) => ({ value: v, label: v, href: "#" }))} />
        <UrlSelect label="Group by" value="Account" options={["None", "Account", "Portfolio"].map((v) => ({ value: v, label: v, href: "#" }))} />
      </div>
    </div>
  );
}

function HoldingsScreen() {
  return (
    <Frame screen="holdings" active="Holdings" wide>
      <PageHeader title="Holdings" description="Current positions across your accounts." />
      <div className="flex flex-col gap-4">
        <HoldingsToolbar view="Detailed" />
        <HoldingsTable groups={demoGroupsByAccount(demoHoldingRows)} showAccount={false} showGroupHeaders />
      </div>
    </Frame>
  );
}

function DividendsScreen() {
  return (
    <Frame screen="dividends" active="Holdings" wide>
      <PageHeader title="Holdings" description="Current positions across your accounts." />
      <div className="flex flex-col gap-4">
        <HoldingsToolbar view="Dividends" />
        <DividendSummary totals={demoYearTotals} />
        <DividendsTable groups={demoGroupsByAccount(demoDividendRows)} showAccount={false} showGroupHeaders sort="income" sortHref={() => "#"} />
      </div>
    </Frame>
  );
}

function CashFlowsScreen() {
  return (
    <Frame screen="cash-flows" active="Cash flows">
      <PageHeader title="Cash flows" description="Money in and out of your accounts, used to calculate returns." />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Needs review ({demoFlowsNeedingReview.length})</CardTitle>
            <CardDescription>
              Broker labels are unreliable. Returns count these as shown until you fix them; shares moved in with no value hide returns
              until you enter one.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {demoFlowsNeedingReview.map((f) => (
                <FlowRow key={f.id} flow={f} accountName={demoAccountNames.get(f.account_id) ?? ""} />
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent deposits and withdrawals</CardTitle>
            <CardDescription>Automatically sorted in the last 90 days.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {demoRecentFlows.map((f) => (
                <FlowRow key={f.id} flow={f} accountName={demoAccountNames.get(f.account_id) ?? ""} />
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </Frame>
  );
}

export default function DemoScreensPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="bg-muted flex flex-col items-start gap-10 p-10">
      <DashboardScreen />
      <HoldingsScreen />
      <DividendsScreen />
      <CashFlowsScreen />
    </main>
  );
}
