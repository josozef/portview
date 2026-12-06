"use client";

import { CheckIcon } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { setSymbolClass } from "@/app/(app)/settings/class-actions";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CLASS_CHOICES } from "@/lib/allocation/class-input";
import type { RowClass } from "@/lib/holdings/classes";
import { cn } from "@/lib/utils";

const DEFAULT = "default";
const INVERSE = "inverse";
const labelOf = (value: string) => CLASS_CHOICES.find((c) => c.value === value)?.label ?? value;

type Shown = { mine: string | null; inverse: boolean; label: string; auto: boolean };

/**
 * A holding's asset class, pickable in place. The choice is saved for the symbol (an option's
 * underlying, a future's root), so every row of that symbol, and the dashboard, follow it.
 */
export function ClassSelect({ cls }: { cls: RowClass }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useOptimistic<Shown, Shown>({ mine: cls.mine, inverse: cls.inverse, label: cls.label, auto: cls.auto }, (_, next) => next);

  const save = (next: Shown, value: string, inverse: boolean) =>
    startTransition(async () => {
      setError(null);
      setShown(next);
      const result = await setSymbolClass(cls.key, value, inverse);
      if (result?.error) setError(result.error);
    });

  const current = shown.mine ?? cls.defaultValue;
  const onValueChange = (v: string) => {
    if (v === INVERSE) {
      if (current) save({ ...shown, mine: current, inverse: !shown.inverse }, current, !shown.inverse);
    } else if (v === DEFAULT) {
      save({ mine: null, inverse: cls.mine ? false : shown.inverse, label: cls.defaultLabel, auto: cls.mine ? cls.auto : shown.auto }, "", false);
    } else {
      save({ mine: v, inverse: shown.inverse, label: labelOf(v), auto: false }, v, shown.inverse);
    }
  };

  return (
    <div>
      <Select value={shown.mine ?? DEFAULT} onValueChange={onValueChange}>
        <SelectTrigger
          size="sm"
          aria-label={`Asset class for ${cls.key}`}
          title={shown.auto ? "Guessed from the security type. Pick a class to set it." : undefined}
          className={cn(
            "-ml-2 h-7 border-transparent px-2 shadow-none hover:border-input data-[state=open]:border-input",
            shown.auto && "text-muted-foreground italic",
            pending && "animate-pulse opacity-60",
          )}
        >
          <SelectValue>
            {shown.label}
            {shown.inverse && <span className="text-muted-foreground text-xs not-italic">inverse</span>}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start">
          <SelectGroup>
            <SelectLabel>{cls.key}</SelectLabel>
            <SelectItem value={DEFAULT}>Default · {cls.defaultLabel}</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          {CLASS_CHOICES.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={INVERSE} disabled={!current} className="pl-2">
            Moves opposite (inverse fund)
            {shown.inverse && <CheckIcon className="text-foreground ml-auto size-4" />}
          </SelectItem>
        </SelectContent>
      </Select>
      {error && <p className="text-loss text-xs">{error}</p>}
    </div>
  );
}
