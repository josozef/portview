import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/empty-state";
import { DividendSummary } from "@/components/holdings/dividend-summary";
import { DividendsTable } from "@/components/holdings/dividends-table";
import { HoldingsTable, type GroupHeader } from "@/components/holdings/holdings-table";
import { Private } from "@/components/privacy/private";
import { HoldingsSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { UrlSelect } from "@/components/url-select";
import { etToday } from "@/lib/dates";
import { loadDividendData } from "@/lib/data/dividends";
import { loadHoldingClasses } from "@/lib/data/holding-classes";
import { includedTotal, loadAccounts, loadLatestSnapshots, loadPortfolios } from "@/lib/data/queries";
import { buildDividendRows, parseDividendSort, sortDividendRows, yearTotals, type DividendSort } from "@/lib/dividends/compute";
import { groupRows, parseGroupBy, parseView, type GroupBy, type HoldingsView } from "@/lib/holdings/groups";
import { buildHoldingRows } from "@/lib/holdings/rows";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { accountMask } from "@/lib/privacy/mode";
import { formatCurrency } from "@/lib/utils";

export const metadata: Metadata = { title: "Holdings" };

type Search = { view?: string; group?: string; account?: string; sort?: string; class?: string };
/** `missing`: only holdings that still need an asset class (the dashboard links here). */
type State = { view: HoldingsView; group: GroupBy; account?: string; sort?: string; missing?: boolean };

const ALL_ACCOUNTS = "all";

function hrefWith(current: State, patch: Partial<State>): string {
  const next = { ...current, ...patch };
  const params = new URLSearchParams();
  if (next.view !== "detailed") params.set("view", next.view);
  if (next.group !== "account") params.set("group", next.group);
  if (next.account) params.set("account", next.account);
  if (next.view === "dividends" && next.sort) params.set("sort", next.sort);
  if (next.missing) params.set("class", "missing");
  const qs = params.toString();
  return qs ? `/holdings?${qs}` : "/holdings";
}

async function Holdings({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const state: State = {
    view: parseView(search.view),
    // The old `?view=flat` link meant one ungrouped list.
    group: search.view === "flat" ? "none" : parseGroupBy(search.group),
    account: search.account,
    sort: search.sort,
    missing: search.class === "missing",
  };
  const supabase = await createClient();
  const accounts = await loadAccounts(supabase);
  if (!accounts.length) return <EmptyState />;

  const [{ data: positions }, latest, portfolios] = await Promise.all([
    supabase.from("positions").select("*").in("account_id", accounts.map((a) => a.id)),
    loadLatestSnapshots(supabase, accounts.map((a) => a.id)),
    loadPortfolios(supabase),
  ]);
  const portfolioNames = new Map(portfolios.map((p) => [p.id, p.name]));
  const total = includedTotal(accounts, latest);
  await connection(); // request time, not prerender: the date below must be today's
  const today = etToday(new Date());
  const visible = accounts.filter((a) => a.include_in_totals && !a.archived_at);
  // An unknown or hidden account id in the URL falls back to all accounts.
  if (state.account && !visible.some((a) => a.id === state.account)) state.account = undefined;
  const scoped = state.account ? visible.filter((a) => a.id === state.account) : visible;
  const scopedIds = new Set(scoped.map((a) => a.id));
  // Weights stay relative to the whole portfolio, even when one account is shown.
  const allRows = buildHoldingRows(positions ?? [], accounts, total, today)
    .filter((r) => scopedIds.has(r.accountId))
    .sort((a, b) => Math.abs(b.marketValue ?? 0) - Math.abs(a.marketValue ?? 0));
  const shownIds = new Set(allRows.map((r) => r.id));
  const classes = await loadHoldingClasses(supabase, (positions ?? []).filter((p) => shownIds.has(p.id)));
  const needingClass = new Set(allRows.filter((r) => classes.get(r.id)?.needsClass).map((r) => classes.get(r.id)!.key));
  const rows = state.missing ? allRows.filter((r) => classes.get(r.id)?.needsClass) : allRows;

  const asOf = scoped.map((a) => latest.get(a.id)?.as_of_date).filter((d): d is string => !!d).sort().at(-1);
  const valueOf = (ids: string[]) => ids.reduce((s, id) => s + Number(latest.get(id)?.total_value ?? 0), 0);
  const shownTotal = state.account ? valueOf([state.account]) : total;
  const detailFor = (accountIds: string[]): React.ReactNode => {
    if (state.group === "none") return null;
    if (state.group === "account") {
      const snap = latest.get(accountIds[0]);
      return snap ? (
        <>
          <Private>{formatCurrency(Number(snap.total_value))}</Private> · cash <Private>{formatCurrency(Number(snap.cash_value ?? 0))}</Private>
        </>
      ) : (
        "No value yet"
      );
    }
    return <Private>{formatCurrency(valueOf(accountIds))}</Private>;
  };
  const toHeaders = <R extends { accountId: string; marketValue: number | null }>(list: R[]): GroupHeader<R>[] =>
    groupRows(list, scoped, state.group, portfolioNames).map((g) => ({ key: g.key, label: g.label, mask: g.mask, detail: detailFor(g.accountIds), rows: g.rows }));

  let body: React.ReactNode;
  if (state.view === "dividends") {
    const sort = parseDividendSort(state.sort);
    const { events, received, refreshedAt } = await loadDividendData(
      supabase,
      scoped.map((a) => a.id),
      [...new Set(rows.map((r) => r.symbol))],
      today,
    );
    const dividendRows = buildDividendRows(rows, events, received, today);
    const groups = toHeaders(dividendRows).map((g) => ({ ...g, rows: sortDividendRows(g.rows, sort) }));
    body = (
      <>
        <DividendSummary totals={yearTotals(dividendRows, events, received, today)} />
        <DividendsTable
          groups={groups}
          showAccount={state.group !== "account" && !state.account}
          showGroupHeaders={state.group !== "none"}
          sort={sort}
          sortHref={(s: DividendSort) => hrefWith(state, { sort: s === "income" ? undefined : s })}
        />
        <p className="text-muted-foreground text-xs">
          Estimates assume current shares and the last 12 months of payouts.{" "}
          {refreshedAt ? `Dividend data refreshed ${refreshedAt.slice(0, 10)}.` : "Dividend data not yet loaded; it refreshes nightly."}
        </p>
      </>
    );
  } else {
    body = (
      <HoldingsTable
        groups={toHeaders(rows.map((r) => ({ ...r, cls: classes.get(r.id) })))}
        showAccount={state.group !== "account" && !state.account}
        showGroupHeaders={state.group !== "none"}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-sm tabular-nums">
          <Private className="font-medium">{formatCurrency(shownTotal)}</Private>
          {asOf && <span className="text-muted-foreground"> · as of {asOf}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <UrlSelect
            label="Account"
            value={state.account ?? ALL_ACCOUNTS}
            className="max-w-64"
            options={[
              { value: ALL_ACCOUNTS, label: "All accounts", href: hrefWith(state, { account: undefined }) },
              ...[...visible]
                .sort((a, b) => a.display_name.localeCompare(b.display_name))
                .map((a) => ({
                  value: a.id,
                  label: <Private mask={accountMask(a.account_type)}>{a.display_name}</Private>,
                  href: hrefWith(state, { account: a.id }),
                })),
            ]}
          />
          <UrlSelect
            label="Show"
            value={state.missing ? "missing" : "all"}
            options={[
              { value: "all", label: "All holdings", href: hrefWith(state, { missing: undefined }) },
              { value: "missing", label: `Needs a class (${needingClass.size})`, href: hrefWith(state, { missing: true }) },
            ]}
          />
          <UrlSelect
            label="View"
            value={state.view}
            options={[
              { value: "detailed", label: "Detailed", href: hrefWith(state, { view: "detailed" }) },
              { value: "dividends", label: "Dividends", href: hrefWith(state, { view: "dividends" }) },
            ]}
          />
          <UrlSelect
            label="Group by"
            value={state.group}
            options={(["none", "account", "portfolio"] as const).map((g) => ({
              value: g,
              label: g === "none" ? "None" : g === "account" ? "Account" : "Portfolio",
              href: hrefWith(state, { group: g }),
            }))}
          />
        </div>
      </div>

      {needingClass.size > 0 && !state.missing && (
        <p className="rounded-md border border-dashed border-amber-500/70 px-3 py-2 text-sm">
          {needingClass.size === 1 ? "1 symbol needs" : `${needingClass.size} symbols need`} an asset class, so the dashboard can place{" "}
          {needingClass.size === 1 ? "it" : "them"}.{" "}
          <Link href={hrefWith(state, { missing: true, view: "detailed" })} className="font-medium underline underline-offset-2">
            Show {needingClass.size === 1 ? "it" : "them"}
          </Link>
        </p>
      )}
      {state.missing && !rows.length ? (
        <p className="text-muted-foreground text-sm">
          Every holding has an asset class.{" "}
          <Link href={hrefWith(state, { missing: undefined })} className="underline underline-offset-2">
            Show all holdings
          </Link>
        </p>
      ) : (
        body
      )}
    </div>
  );
}

export default function HoldingsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <>
      <PageHeader title="Holdings" description="Current positions across your accounts." />
      <SetupNotice />
      {isSupabaseConfigured ? (
        <Suspense fallback={<HoldingsSkeleton />}>
          <Holdings searchParams={searchParams} />
        </Suspense>
      ) : (
        <EmptyState />
      )}
    </>
  );
}
