"use client";

import { useActionState } from "react";

import type { ActionState } from "@/app/(app)/settings/actions";
import { saveManualAccountClass } from "@/app/(app)/settings/class-actions";
import { SubmitButton } from "@/components/submit-button";
import { CLASS_CHOICES } from "@/lib/allocation/class-input";

const selectClass = "border-input bg-transparent h-8 rounded-md border px-2 text-sm shadow-xs";

/** Asset class for a whole manual account; blank means the default (futures account → Cash). */
export function ManualAccountClassForm({ accountId, value, isFutures }: { accountId: string; value: string; isFutures: boolean }) {
  const [state, save] = useActionState<ActionState, FormData>(saveManualAccountClass.bind(null, accountId), null);
  return (
    <form action={save} className="flex flex-wrap items-center gap-3 text-sm">
      <label htmlFor={`class-${accountId}`} className="text-muted-foreground">
        Asset class
      </label>
      <select id={`class-${accountId}`} name="asset_class" defaultValue={value} className={selectClass}>
        <option value="">{isFutures ? "Default (counts as Cash)" : "Default (Unclassified)"}</option>
        {CLASS_CHOICES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <SubmitButton size="sm" variant="outline" pendingLabel="Saving…" doneLabel="Saved">
        Save
      </SubmitButton>
      {state?.error && <p className="text-loss w-full">{state.error}</p>}
    </form>
  );
}
