"use client";

import { useActionState } from "react";

import type { ActionState } from "@/app/(app)/settings/actions";
import { saveManualAccountClass, saveSymbolClass } from "@/app/(app)/settings/class-actions";
import { SubmitButton } from "@/components/submit-button";
import { CLASS_CHOICES } from "@/lib/allocation/class-input";

const selectClass = "border-input bg-transparent h-8 rounded-md border px-2 text-sm shadow-xs";

export type SymbolClassRow = { symbol: string; value: string; inverse: boolean; mine: boolean };

function SymbolRow({ row }: { row: SymbolClassRow }) {
  const [state, save] = useActionState<ActionState, FormData>(saveSymbolClass.bind(null, row.symbol), null);
  return (
    <li className="py-2">
      <form action={save} className="flex flex-wrap items-center gap-3">
        <span className="w-28 font-medium tabular-nums">{row.symbol}</span>
        <select name="asset_class" defaultValue={row.value} aria-label={`Asset class for ${row.symbol}`} className={selectClass}>
          <option value="">{row.mine ? "Remove my choice" : "Choose…"}</option>
          {CLASS_CHOICES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <label className="text-muted-foreground flex items-center gap-1.5 text-sm">
          <input type="checkbox" name="inverse" defaultChecked={row.inverse} />
          Moves opposite (inverse fund)
        </label>
        <SubmitButton size="sm" variant="outline" pendingLabel="Saving…" doneLabel="Saved" className="ml-auto">
          Save
        </SubmitButton>
      </form>
      {state?.error && <p className="text-loss text-sm">{state.error}</p>}
    </li>
  );
}

/** Held symbols with no built-in class, plus the ones the user has classified. */
export function ClassifySymbols({ rows }: { rows: SymbolClassRow[] }) {
  if (!rows.length) return <p className="text-muted-foreground text-sm">Every held symbol is classified.</p>;
  return <ul className="divide-y">{rows.map((r) => <SymbolRow key={r.symbol} row={r} />)}</ul>;
}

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
