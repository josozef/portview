import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";

import { addFlow } from "@/app/(app)/cash-flows/actions";
import { FlowKindSelect, FlowRow } from "@/components/cash-flows/flow-row";
import { EmptyState } from "@/components/empty-state";
import { Private } from "@/components/privacy/private";
import { CardsSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { SubmitButton } from "@/components/submit-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addDays, etToday } from "@/lib/dates";
import { loadAccounts } from "@/lib/data/queries";
import { accountMask } from "@/lib/privacy/mode";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cash flows" };

async function CashFlows() {
  const supabase = await createClient();
  const accounts = await loadAccounts(supabase);
  if (!accounts.length) return <EmptyState />;
  const names = new Map(accounts.map((a) => [a.id, a.display_name]));
  const masks = new Map(accounts.map((a) => [a.id, accountMask(a.account_type)]));
  await connection(); // request time, not prerender: the date below must be today's
  const today = etToday(new Date());

  const [{ data: review }, { data: recent }] = await Promise.all([
    supabase.from("cash_flows").select("*").eq("status", "needs_review").order("flow_date", { ascending: false }),
    supabase
      .from("cash_flows")
      .select("*")
      .eq("status", "auto")
      .gte("flow_date", addDays(today, -90))
      .order("flow_date", { ascending: false }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Needs review ({review?.length ?? 0})</CardTitle>
          <CardDescription>
            Broker labels are unreliable. Returns count these as shown until you fix them; shares moved in with no value
            hide returns until you enter one.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {review?.length ? (
            <ul className="divide-y">
              {review.map((f) => (
                <FlowRow key={f.id} flow={f} accountName={names.get(f.account_id) ?? ""} accountMask={masks.get(f.account_id) ?? accountMask(null)} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">Nothing to review.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent deposits and withdrawals</CardTitle>
          <CardDescription>Automatically sorted in the last 90 days.</CardDescription>
        </CardHeader>
        <CardContent>
          {recent?.length ? (
            <ul className="divide-y">
              {recent.map((f) => (
                <FlowRow key={f.id} flow={f} accountName={names.get(f.account_id) ?? ""} accountMask={masks.get(f.account_id) ?? accountMask(null)} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">None in the last 90 days.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a cash flow</CardTitle>
          <CardDescription>For money the sync missed. Positive is money in, negative is money out.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {accounts.map((a) => (
            <form key={a.id} action={addFlow.bind(null, a.id)} className="flex flex-wrap items-center gap-2">
              <Private mask={accountMask(a.account_type)} className="w-40 truncate text-sm">
                {a.display_name}
              </Private>
              <Input name="flow_date" type="date" defaultValue={today} className="h-8 w-40" aria-label="Date" required />
              <Input name="amount" inputMode="decimal" placeholder="Amount" className="h-8 w-32" aria-label="Amount" required />
              <FlowKindSelect defaultValue="deposit" />
              <Input name="description" placeholder="Note (optional)" className="h-8 w-48" aria-label="Note" />
              <SubmitButton size="sm" variant="outline" pendingLabel="Adding…" doneLabel="Added">
                Add
              </SubmitButton>
            </form>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CashFlowsPage() {
  return (
    <>
      <PageHeader title="Cash flows" description="Money in and out of your accounts, used to calculate returns." />
      <SetupNotice />
      {isSupabaseConfigured ? (
        <Suspense fallback={<CardsSkeleton cards={3} />}>
          <CashFlows />
        </Suspense>
      ) : (
        <EmptyState />
      )}
    </>
  );
}
