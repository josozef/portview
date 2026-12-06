import { connection as requestTime } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";

import { disconnect, linkBrokerage, syncNow } from "@/app/(app)/settings/actions";
import { CardsSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";
import { AccountsList } from "@/components/settings/accounts-list";
import { ClassifySymbols, ManualAccountClassForm, type SymbolClassRow } from "@/components/settings/classify-symbols";
import { ConnectionForm } from "@/components/settings/connection-form";
import { ManualAccountForm } from "@/components/settings/manual-account-form";
import { ManualPositionsEditor } from "@/components/settings/manual-positions-editor";
import { PortfoliosEditor } from "@/components/settings/portfolios-editor";
import { StatementImport } from "@/components/settings/statement-import";
import { UpdateValueForm } from "@/components/settings/update-value-form";
import { SetupNotice } from "@/components/setup-notice";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/submit-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { insightsEnabled } from "@/lib/insights/store";

import { AiInsightsToggle } from "./ai-insights-toggle";
import { choiceValue } from "@/lib/allocation/class-input";
import { classKeyFor } from "@/lib/allocation/classify";
import { ytdStart } from "@/lib/dashboard/compute";
import { etToday, marketDate } from "@/lib/dates";
import { loadLatestSnapshots, loadPortfolios } from "@/lib/data/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

type Search = { linked?: string; history?: string; synced?: string; error?: string };

function Notice({ tone, children }: { tone: "info" | "error"; children: React.ReactNode }) {
  return (
    <div className={`mb-4 rounded-lg border p-3 text-sm ${tone === "error" ? "border-loss/40 text-loss" : "bg-muted/50"}`}>
      {children}
    </div>
  );
}

async function SettingsContent({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const [{ data: connection }, { data: accounts }, portfolios] = await Promise.all([
    supabase.from("provider_connections_public").select("*").maybeSingle(),
    supabase.from("accounts").select("*").is("archived_at", null).order("created_at"),
    loadPortfolios(supabase),
  ]);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const aiEnabled = user ? await insightsEnabled(supabase, user.id).catch(() => true) : true;
  const portfolioOptions = portfolios.map((p) => ({ id: p.id, name: p.name }));
  const portfolioRows = portfolios.map((p) => ({
    ...p,
    accountCount: (accounts ?? []).filter((a) => a.portfolio_id === p.id).length,
  }));
  const manual = (accounts ?? []).filter((a) => a.source === "manual");
  const manualIds = manual.map((a) => a.id);
  const syncedIds = (accounts ?? []).filter((a) => a.source !== "manual").map((a) => a.id);
  const [manualLatest, { data: manualPositions }, firstSyncs] = await Promise.all([
    loadLatestSnapshots(supabase, manualIds),
    manualIds.length ? supabase.from("positions").select("*").in("account_id", manualIds).order("symbol") : Promise.resolve({ data: [] }),
    Promise.all(
      syncedIds.map(async (id) => {
        const { data } = await supabase.from("account_snapshots").select("as_of_date").eq("account_id", id).eq("source", "sync").order("as_of_date").limit(1);
        return [id, data?.[0]?.as_of_date ?? null] as const;
      }),
    ),
  ]);
  const firstSyncOf = new Map(firstSyncs);
  const importAccounts = (accounts ?? []).map((a) => ({ id: a.id, name: a.display_name, source: a.source, firstSyncDate: firstSyncOf.get(a.id) ?? null }));
  const classRows = await loadSymbolClassRows(supabase, (accounts ?? []).filter((a) => a.source !== "manual").map((a) => a.id));
  await requestTime(); // request time, not prerender: the date below must be today's
  const defaultDate = marketDate(new Date());

  return (
    <>
      {params.error && <Notice tone="error">{params.error}</Notice>}
      {params.linked && (
        <Notice tone="info">
          Brokerage linked and synced.
          {params.history === "0" &&
            " Value history isn't available, so YTD can't be filled in yet. Turn on the free balance history add-on in the SnapTrade dashboard, then link again, or use \"Enter a starting value\" under each account below."}
        </Notice>
      )}
      {params.synced && <Notice tone="info">Sync finished.</Notice>}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>SnapTrade</CardTitle>
          <CardDescription>Read-only connection to your brokerages. Syncs nightly.</CardDescription>
        </CardHeader>
        <CardContent>
          {!connection ? (
            <ConnectionForm />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={connection.status === "active" ? "secondary" : "destructive"}>{connection.status}</Badge>
                <span className="text-muted-foreground">
                  Client ID {connection.client_id.slice(0, 8)}… · last synced{" "}
                  {connection.last_synced_at ? new Date(connection.last_synced_at).toLocaleString("en-US", { timeZone: "America/New_York" }) : "never"}
                </span>
              </div>
              {connection.status === "error" && connection.last_error && (
                <p className="text-loss text-sm">Last sync failed: {connection.last_error}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {connection.status === "error" ? (
                  <form action={linkBrokerage.bind(null, connection.id, true)}>
                    <SubmitButton pendingLabel="Opening…">Reconnect</SubmitButton>
                  </form>
                ) : null}
                <form action={linkBrokerage.bind(null, connection.id, false)}>
                  <SubmitButton variant={connection.status === "error" ? "outline" : "default"} pendingLabel="Opening…">
                    Link a brokerage
                  </SubmitButton>
                </form>
                <form action={syncNow.bind(null, connection.id)}>
                  <SubmitButton variant="outline" pendingLabel="Syncing… (can take a minute)">Sync now</SubmitButton>
                </form>
                <form action={disconnect.bind(null, connection.id)}>
                  <SubmitButton variant="ghost" pendingLabel="Disconnecting…">Disconnect</SubmitButton>
                </form>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Portfolios</CardTitle>
          <CardDescription>Group accounts into portfolios, such as Safe and Risky, to view them separately on the dashboard and holdings.</CardDescription>
        </CardHeader>
        <CardContent>
          <PortfoliosEditor portfolios={portfolioRows} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Accounts</CardTitle>
          <CardDescription>Name accounts, choose their portfolio, and choose which count toward totals.</CardDescription>
        </CardHeader>
        <CardContent>
          <AccountsList accounts={accounts ?? []} portfolios={portfolioOptions} startValueDate={ytdStart(etToday(new Date()))} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Backfill from statements</CardTitle>
          <CardDescription>
            Drop in monthly statement PDFs to build real value history from each statement&apos;s ending value, with no transactions
            counted. The files are read in your browser and never uploaded. For linked accounts, values before the first sync replace the
            broker&apos;s estimated history.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StatementImport accounts={importAccounts} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Manual accounts</CardTitle>
          <CardDescription>Accounts you update by hand, such as the Schwab futures account.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {manual.map((a) => {
            const latest = manualLatest.get(a.id);
            return (
              <section key={a.id} className="flex flex-col gap-3 border-b pb-6">
                <div>
                  <h3 className="font-medium">{a.display_name}</h3>
                  <p className="text-muted-foreground text-sm tabular-nums">
                    {latest ? `${formatCurrency(Number(latest.total_value))} as of ${latest.as_of_date}` : "No value yet"}
                  </p>
                </div>
                <UpdateValueForm accountId={a.id} defaultDate={defaultDate} />
                <ManualAccountClassForm accountId={a.id} value={a.asset_class ? choiceValue(a.asset_class, a.sub_class) : ""} isFutures={a.account_type === "futures"} />
                <ManualPositionsEditor
                  accountId={a.id}
                  initial={(manualPositions ?? [])
                    .filter((p) => p.account_id === a.id)
                    .map((p) => ({
                      symbol: p.symbol,
                      kind: p.kind,
                      units: Number(p.units),
                      price: p.price === null ? null : Number(p.price),
                      multiplier: Number(p.multiplier),
                    }))}
                />
              </section>
            );
          })}
          <ManualAccountForm portfolios={portfolioOptions} />
        </CardContent>
      </Card>

      <Card id="classify" className="mt-6 scroll-mt-20">
        <CardHeader>
          <CardTitle>Classify symbols</CardTitle>
          <CardDescription>
            Holdings PortSniper doesn&apos;t recognise yet, and any you&apos;ve classified yourself. The dashboard groups them by what they move with.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClassifySymbols rows={classRows} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>AI portfolio read</CardTitle>
          <CardDescription>
            An AI model (Claude, by Anthropic) reads a summary of your holdings: symbols, asset classes and percentages. It never sees dollar amounts,
            account numbers or your name. Anthropic does not train on this data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AiInsightsToggle enabled={aiEnabled} />
        </CardContent>
      </Card>
    </>
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Held symbols (synced accounts) with no shared class, plus every symbol the user classified. */
async function loadSymbolClassRows(supabase: Supabase, accountIds: string[]): Promise<SymbolClassRow[]> {
  const [{ data: positions }, { data: mine }] = await Promise.all([
    accountIds.length
      ? supabase.from("positions").select("symbol, kind, underlying_symbol").in("account_id", accountIds).neq("kind", "cash_equivalent")
      : Promise.resolve({ data: [] }),
    supabase.from("user_instrument_classes").select("symbol, asset_class, sub_class, direction"),
  ]);
  // Stocks fall back to Equities with confidence; list them only if the user classified them.
  const held = [...new Set((positions ?? []).filter((p) => p.kind !== "stock").map(classKeyFor))];
  const { data: shared } = held.length ? await supabase.from("instrument_classes").select("symbol").in("symbol", held) : { data: [] };
  const known = new Set((shared ?? []).map((r) => r.symbol));
  const rows = new Map<string, SymbolClassRow>();
  for (const symbol of held) if (!known.has(symbol)) rows.set(symbol, { symbol, value: "", inverse: false, mine: false });
  for (const r of mine ?? []) rows.set(r.symbol, { symbol: r.symbol, value: choiceValue(r.asset_class, r.sub_class), inverse: r.direction === -1, mine: true });
  return [...rows.values()].sort((a, b) => Number(a.mine) - Number(b.mine) || a.symbol.localeCompare(b.symbol));
}

export default function SettingsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <>
      <PageHeader title="Settings" description="Connections and accounts." />
      <SetupNotice />
      {isSupabaseConfigured && (
        <Suspense fallback={<CardsSkeleton cards={3} />}>
          <SettingsContent searchParams={searchParams} />
        </Suspense>
      )}
    </>
  );
}
