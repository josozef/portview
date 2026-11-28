import type { Metadata } from "next";

import { HoldingsTable } from "@/components/holdings-table";
import { PageHeader } from "@/components/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { sampleHoldings, summarize } from "@/lib/data/sample";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  // TODO: load the signed-in user's holdings from Supabase.
  const holdings = sampleHoldings;
  const { marketValue, costBasis, gain, gainPct } = summarize(holdings);

  const stats = [
    { label: "Market value", value: formatCurrency(marketValue) },
    { label: "Cost basis", value: formatCurrency(costBasis) },
    {
      label: "Total gain",
      value: `${formatCurrency(gain)} (${formatPercent(gainPct)})`,
      tone: gain >= 0 ? "text-gain" : "text-loss",
    },
    { label: "Positions", value: String(holdings.length) },
  ];

  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your portfolio." />
      <SetupNotice />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="gap-2">
            <CardHeader>
              <CardDescription>{s.label}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className={cn("text-xl font-semibold tabular-nums", s.tone)}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Top holdings</CardTitle>
          <CardDescription>Charts for performance and allocation go here next.</CardDescription>
        </CardHeader>
        <CardContent>
          <HoldingsTable holdings={holdings} />
        </CardContent>
      </Card>
    </>
  );
}
