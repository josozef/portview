import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";

import { EmptyState } from "@/components/empty-state";
import { HoldingsTable, type GroupHeader } from "@/components/holdings/holdings-table";
import { PageHeader } from "@/components/page-header";
import { SegmentedLinks } from "@/components/segmented-links";
import { SetupNotice } from "@/components/setup-notice";
import { Card, CardContent } from "@/components/ui/card";
import { etToday } from "@/lib/dates";
import { includedTotal, loadAccounts, loadLatestSnapshots } from "@/lib/data/queries";
import { groupRows, parseGroupBy, parseView, type GroupBy, type HoldingsView } from "@/lib/holdings/groups";
import { buildHoldingRows } from "@/lib/holdings/rows";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";

export const metadata: Metadata = { title: "Holdings" };

type Search = { view?: string; group?: string; sort?: string };
type State = { view: HoldingsView; group: GroupBy; sort?: string };

function hrefWith(current: State, patch: Partial<State>): string {
  const next = { ...current, ...patch };
  const params = new URLSearchParams();
  if (next.view !== "detailed") params.set("view", next.view);
  if (next.group !== "account") params.set("group", next.group);
  if (next.view === "dividends" && next.sort) params.set("sort", next.sort);
  const qs = params.toString();
  return qs ? `/holdings?${qs}` : "/holdings";
}

async function Holdings({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const state: State = {
    view: parseView(search.view),
    // The old `?view=flat` link meant one ungrouped list.
    group: search.view === "flat" ? "none" : parseGroupBy(search.group),
    sort: search.sort,
  };
  const supabase = await createClient();
  const accounts = await loadAccounts(supabase);
  if (!accounts.length) return <EmptyState />;

  const [{ data: positions }, latest] = await Promise.all([
    supabase.from("positions").select("*").in("account_id", accounts.map((a) => a.id)),
    loadLatestSnapshots(supabase, accounts.map((a) => a.id)),
  ]);
  const total = includedTotal(accounts, latest);
  await connection(); // request time, not prerender: the date below must be today's
  const today = etToday(new Date());
  const rows = buildHoldingRows(positions ?? [], accounts, total, today)
    .sort((a, b) => Math.abs(b.marketValue ?? 0) - Math.abs(a.marketValue ?? 0));

  const visible = accounts.filter((a) => a.include_in_totals && !a.archived_at);
  const asOf = visible.map((a) => latest.get(a.id)?.as_of_date).filter((d): d is string => !!d).sort().at(-1);
  const valueOf = (ids: string[]) => ids.reduce((s, id) => s + Number(latest.get(id)?.total_value ?? 0), 0);
  const detailFor = (accountIds: string[]): string | null => {
    if (state.group === "none") return null;
    if (state.group === "account") {
      const snap = latest.get(accountIds[0]);
      return snap ? `${formatCurrency(Number(snap.total_value))} · cash ${formatCurrency(Number(snap.cash_value ?? 0))}` : "No value yet";
    }
    return formatCurrency(valueOf(accountIds));
  };
  const groups: GroupHeader[] = groupRows(rows, visible, state.group).map((g) => ({
    key: g.key,
    label: g.label,
    detail: detailFor(g.accountIds),
    rows: g.rows,
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-sm tabular-nums">
          <span className="font-medium">{formatCurrency(total)}</span>
          {asOf && <span className="text-muted-foreground"> · as of {asOf}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-xs">View</span>
            <SegmentedLinks
              label="View"
              options={[
                { href: hrefWith(state, { view: "detailed" }), label: "Detailed", active: state.view === "detailed" },
                { href: hrefWith(state, { view: "dividends" }), label: "Dividends", active: state.view === "dividends" },
              ]}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-xs">Group by</span>
            <SegmentedLinks
              label="Group by"
              options={(["none", "account", "portfolio"] as const).map((g) => ({
                href: hrefWith(state, { group: g }),
                label: g === "none" ? "None" : g === "account" ? "Account" : "Portfolio",
                active: state.group === g,
              }))}
            />
          </div>
        </div>
      </div>

      {state.view === "dividends" ? (
        <p className="text-muted-foreground text-sm">Dividends view coming soon.</p>
      ) : (
        <Card>
          <CardContent>
            <HoldingsTable groups={groups} showAccount={state.group !== "account"} showGroupHeaders={state.group !== "none"} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function HoldingsPage({ searchParams }: { searchParams: Promise<Search> }) {
  // data-wide sits outside Suspense so the page is full width from the first paint.
  return (
    <div data-wide>
      <PageHeader title="Holdings" description="Current positions across your accounts." />
      <SetupNotice />
      {isSupabaseConfigured ? (
        <Suspense>
          <Holdings searchParams={searchParams} />
        </Suspense>
      ) : (
        <EmptyState />
      )}
    </div>
  );
}
