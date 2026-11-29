import type { Metadata } from "next";
import { Suspense } from "react";

import { disconnect, linkBrokerage, syncNow } from "@/app/(app)/settings/actions";
import { PageHeader } from "@/components/page-header";
import { AccountsList } from "@/components/settings/accounts-list";
import { ConnectionForm } from "@/components/settings/connection-form";
import { SetupNotice } from "@/components/setup-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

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
  const [{ data: connection }, { data: accounts }] = await Promise.all([
    supabase.from("provider_connections_public").select("*").maybeSingle(),
    supabase.from("accounts").select("*").is("archived_at", null).order("created_at"),
  ]);

  return (
    <>
      {params.error && <Notice tone="error">{params.error}</Notice>}
      {params.linked && (
        <Notice tone="info">
          Brokerage linked and synced.
          {params.history === "0" &&
            " Value history isn't available, so YTD can't be filled in yet. Turn on the free balance history add-on in the SnapTrade dashboard, then link again (or enter December 31 values as manual snapshots)."}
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
                    <Button type="submit">Reconnect</Button>
                  </form>
                ) : null}
                <form action={linkBrokerage.bind(null, connection.id, false)}>
                  <Button type="submit" variant={connection.status === "error" ? "outline" : "default"}>
                    Link a brokerage
                  </Button>
                </form>
                <form action={syncNow.bind(null, connection.id)}>
                  <Button type="submit" variant="outline">Sync now</Button>
                </form>
                <form action={disconnect.bind(null, connection.id)}>
                  <Button type="submit" variant="ghost">Disconnect</Button>
                </form>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Accounts</CardTitle>
          <CardDescription>Name accounts, group them (e.g. Safe and Risky), and choose which count toward totals.</CardDescription>
        </CardHeader>
        <CardContent>
          <AccountsList accounts={accounts ?? []} />
        </CardContent>
      </Card>
    </>
  );
}

export default function SettingsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <>
      <PageHeader title="Settings" description="Connections and accounts." />
      <SetupNotice />
      {isSupabaseConfigured && (
        <Suspense>
          <SettingsContent searchParams={searchParams} />
        </Suspense>
      )}
    </>
  );
}
