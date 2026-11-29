import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/empty-state";
import { HoldingsTable } from "@/components/holdings/holdings-table";
import { PageHeader } from "@/components/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { etToday } from "@/lib/dates";
import { includedTotal, loadAccounts, loadLatestSnapshots } from "@/lib/data/queries";
import { buildHoldingRows } from "@/lib/holdings/rows";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";

export const metadata: Metadata = { title: "Holdings" };

async function Holdings({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const flat = view === "flat";
  const supabase = await createClient();
  const accounts = await loadAccounts(supabase);
  if (!accounts.length) return <EmptyState />;

  const [{ data: positions }, latest] = await Promise.all([
    supabase.from("positions").select("*").in("account_id", accounts.map((a) => a.id)),
    loadLatestSnapshots(supabase, accounts.map((a) => a.id)),
  ]);
  const total = includedTotal(accounts, latest);
  await connection(); // request time, not prerender: the date below must be today's
  const rows = buildHoldingRows(positions ?? [], accounts, total, etToday(new Date()))
    .sort((a, b) => Math.abs(b.marketValue ?? 0) - Math.abs(a.marketValue ?? 0));

  const toggle = (
    <Link href={flat ? "/holdings" : "/holdings?view=flat"} className="text-sm underline underline-offset-4">
      {flat ? "Group by account" : "Show as one list"}
    </Link>
  );

  if (flat) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>All holdings</CardTitle>
          {toggle}
        </CardHeader>
        <CardContent>
          <HoldingsTable rows={rows} showAccount />
        </CardContent>
      </Card>
    );
  }

  const included = accounts.filter((a) => a.include_in_totals);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">{toggle}</div>
      {included.map((a) => {
        const accountRows = rows.filter((r) => r.accountId === a.id);
        const snap = latest.get(a.id);
        return (
          <Card key={a.id}>
            <CardHeader>
              <CardTitle>{a.display_name}</CardTitle>
              <CardDescription className="tabular-nums">
                {snap ? `${formatCurrency(Number(snap.total_value))} · cash ${formatCurrency(Number(snap.cash_value ?? 0))} · as of ${snap.as_of_date}` : "No value yet"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {accountRows.length ? (
                <HoldingsTable rows={accountRows} showAccount={false} />
              ) : (
                <p className="text-muted-foreground text-sm">No positions.</p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export default function HoldingsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  return (
    <>
      <PageHeader title="Holdings" description="Current positions across your accounts." />
      <SetupNotice />
      {isSupabaseConfigured ? (
        <Suspense>
          <Holdings searchParams={searchParams} />
        </Suspense>
      ) : (
        <EmptyState />
      )}
    </>
  );
}
