"use client";

import { useActionState } from "react";

import type { ActionState } from "@/app/(app)/settings/actions";
import { recordManualValueForm } from "@/app/(app)/settings/manual-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function UpdateValueForm({ accountId, defaultDate }: { accountId: string; defaultDate: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(recordManualValueForm.bind(null, accountId), null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`date-${accountId}`} className="text-xs">
            As of
          </Label>
          <Input id={`date-${accountId}`} name="as_of_date" type="date" defaultValue={defaultDate} required className="h-8 w-40" />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`value-${accountId}`} className="text-xs">
            Net liquidation value
          </Label>
          <Input id={`value-${accountId}`} name="total_value" inputMode="decimal" placeholder="12,500.00" required className="h-8 w-36 tabular-nums" />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`cash-${accountId}`} className="text-xs">
            Cash (optional)
          </Label>
          <Input id={`cash-${accountId}`} name="cash_value" inputMode="decimal" className="h-8 w-32 tabular-nums" />
        </div>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save value"}
        </Button>
      </div>
      {state?.error && <p className="text-loss text-sm">{state.error}</p>}
      {state?.ok && <p className="text-muted-foreground text-sm">Saved.</p>}
    </form>
  );
}
