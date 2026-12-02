"use client";

import { useActionState, useState } from "react";

import type { ActionState } from "@/app/(app)/settings/actions";
import { createManualAccountForm } from "@/app/(app)/settings/manual-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PortfolioLite } from "@/lib/portfolios/portfolios";

const selectClass = "border-input bg-transparent h-9 rounded-md border px-3 text-sm shadow-xs";

export function ManualAccountForm({
  brokerageAccounts,
  portfolios,
}: {
  brokerageAccounts: { id: string; display_name: string }[];
  portfolios: PortfolioLite[];
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createManualAccountForm, null);
  const [type, setType] = useState("futures");

  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        For accounts SnapTrade can&apos;t see, like a futures account. You enter its value from time to time.
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="manual-name">Name</Label>
        <Input id="manual-name" name="display_name" defaultValue="Schwab Futures" maxLength={100} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="manual-type">Type</Label>
        <select id="manual-type" name="account_type" value={type} onChange={(e) => setType(e.target.value)} className={selectClass}>
          <option value="futures">Futures</option>
          <option value="brokerage">Brokerage</option>
          <option value="ira">IRA</option>
          <option value="roth">Roth IRA</option>
          <option value="hsa">HSA</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="manual-group">Portfolio</Label>
        <select id="manual-group" name="portfolio_id" defaultValue="" className={selectClass}>
          <option value="">No portfolio</option>
          {portfolios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {type === "futures" && brokerageAccounts.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="manual-linked">Mirror sweeps from</Label>
          <select id="manual-linked" name="linked_account_id" defaultValue="" className={selectClass}>
            <option value="">None</option>
            {brokerageAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.display_name}
              </option>
            ))}
          </select>
          <p className="text-muted-foreground text-xs">
            Money swept between this brokerage account and the futures account then moves between your accounts instead of counting as a
            deposit or withdrawal.
          </p>
        </div>
      )}
      {state?.error && <p className="text-loss text-sm">{state.error}</p>}
      {state?.ok && <p className="text-sm">Account added. Enter its value below.</p>}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Adding…" : "Add manual account"}
      </Button>
    </form>
  );
}
