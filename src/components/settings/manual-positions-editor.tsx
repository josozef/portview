"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import type { ActionState } from "@/app/(app)/settings/actions";
import { replaceManualPositions } from "@/app/(app)/settings/manual-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseAmount, type ManualPositionRow } from "@/lib/manual/inputs";
import type { PositionKind } from "@/types/database";

type Draft = { symbol: string; kind: PositionKind; units: string; price: string; multiplier: string };

const KINDS: { id: PositionKind; label: string }[] = [
  { id: "future", label: "Future" },
  { id: "option", label: "Option" },
  { id: "stock", label: "Stock" },
  { id: "etf", label: "ETF" },
  { id: "other", label: "Other" },
];

const empty = (): Draft => ({ symbol: "", kind: "future", units: "", price: "", multiplier: "1" });

export function ManualPositionsEditor({ accountId, initial }: { accountId: string; initial: ManualPositionRow[] }) {
  const [rows, setRows] = useState<Draft[]>(() =>
    initial.map((p) => ({ symbol: p.symbol, kind: p.kind, units: String(p.units), price: p.price === null ? "" : String(p.price), multiplier: String(p.multiplier) })),
  );
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();

  const update = (i: number, patch: Partial<Draft>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const save = () => {
    const parsed: ManualPositionRow[] = [];
    for (const r of rows) {
      if (!r.symbol.trim()) continue;
      const units = parseAmount(r.units);
      const price = parseAmount(r.price);
      const multiplier = parseAmount(r.multiplier) ?? 1;
      if (units === undefined || Number.isNaN(units) || Number.isNaN(price ?? 0) || Number.isNaN(multiplier)) {
        setState({ error: `Check the numbers for ${r.symbol}.` });
        return;
      }
      parsed.push({ symbol: r.symbol, kind: r.kind, units, price: price ?? null, multiplier });
    }
    startTransition(async () => setState(await replaceManualPositions(accountId, parsed)));
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-xs">
        Optional, for reference on the Holdings page. Futures show notional value (units × price × multiplier); the account value above is what
        counts toward totals.
      </p>
      {rows.length > 0 && (
        <div className="grid grid-cols-[1fr_6rem_5rem_6rem_5rem_auto] gap-2 text-xs">
          <span className="text-muted-foreground">Symbol</span>
          <span className="text-muted-foreground">Kind</span>
          <span className="text-muted-foreground">Units</span>
          <span className="text-muted-foreground">Price</span>
          <span className="text-muted-foreground">Multiplier</span>
          <span />
          {rows.map((r, i) => (
            <div key={i} className="contents">
              <Input aria-label="Symbol" value={r.symbol} onChange={(e) => update(i, { symbol: e.target.value })} placeholder="/MES" className="h-8" />
              <select
                aria-label="Kind"
                value={r.kind}
                onChange={(e) => update(i, { kind: e.target.value as PositionKind })}
                className="border-input h-8 rounded-md border bg-transparent px-2"
              >
                {KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
              <Input aria-label="Units" value={r.units} onChange={(e) => update(i, { units: e.target.value })} inputMode="decimal" className="h-8 tabular-nums" />
              <Input aria-label="Price" value={r.price} onChange={(e) => update(i, { price: e.target.value })} inputMode="decimal" className="h-8 tabular-nums" />
              <Input aria-label="Multiplier" value={r.multiplier} onChange={(e) => update(i, { multiplier: e.target.value })} inputMode="decimal" className="h-8 tabular-nums" />
              <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${r.symbol || "row"}`} onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, empty()])}>
          <Plus className="size-4" /> Add position
        </Button>
        <Button type="button" size="sm" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save positions"}
        </Button>
      </div>
      {state?.error && <p className="text-loss text-sm">{state.error}</p>}
      {state?.ok && <p className="text-muted-foreground text-sm">Positions saved.</p>}
    </div>
  );
}
