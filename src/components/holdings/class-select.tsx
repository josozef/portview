"use client";

import { CheckIcon, CircleAlertIcon } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { setSymbolClass } from "@/app/(app)/holdings/class-actions";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CLASS_CHOICES } from "@/lib/allocation/class-input";
import type { RowClass } from "@/lib/holdings/classes";
import { cn } from "@/lib/utils";

const DEFAULT = "default";
const INVERSE = "inverse";
const labelOf = (value: string) => CLASS_CHOICES.find((c) => c.value === value)?.label ?? value;

type Shown = { mine: string | null; inverse: boolean; label: string | null };

/**
 * A holding's asset class, pickable in place. The choice is saved for the symbol (an option's
 * underlying, a future's root), so every row of that symbol, and the dashboard, follow it.
 * A holding nothing places shows a prompt to choose instead of a guess.
 */
export function ClassSelect({ cls }: { cls: RowClass }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useOptimistic<Shown, Shown>({ mine: cls.mine, inverse: cls.inverse, label: cls.label }, (_, next) => next);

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
      save({ mine: null, inverse: false, label: cls.defaultLabel }, "", false);
    } else {
      save({ mine: v, inverse: shown.inverse, label: labelOf(v) }, v, shown.inverse);
    }
  };

  const missing = shown.label === null;
  // No value at all when nothing places the holding, so the trigger shows the prompt.
  const value = shown.mine ?? (cls.defaultValue ? DEFAULT : "");

  return (
    <div>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger
          size="sm"
          aria-label={`Asset class for ${cls.key}`}
          className={cn(
            "-ml-2 h-7 px-2 shadow-none",
            missing
              ? "border-dashed border-amber-500/70 text-amber-700 dark:text-amber-400 data-[placeholder]:text-amber-700 dark:data-[placeholder]:text-amber-400"
              : "border-transparent hover:border-input data-[state=open]:border-input",
            pending && "animate-pulse opacity-60",
          )}
        >
          <SelectValue placeholder={<span className="flex items-center gap-1.5"><CircleAlertIcon className="size-3.5 text-amber-600" />Choose class</span>}>
            {missing ? null : (
              <>
                {shown.label}
                {shown.inverse && <span className="text-muted-foreground text-xs">inverse</span>}
              </>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start">
          <SelectGroup>
            <SelectLabel>{cls.key}</SelectLabel>
            {cls.defaultLabel ? (
              <SelectItem value={DEFAULT}>Default · {cls.defaultLabel}</SelectItem>
            ) : (
              shown.mine && <SelectItem value={DEFAULT}>Clear my choice</SelectItem>
            )}
          </SelectGroup>
          {(cls.defaultLabel || shown.mine) && <SelectSeparator />}
          {CLASS_CHOICES.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={INVERSE} disabled={!current}>
            Moves opposite (inverse fund)
            {shown.inverse && <CheckIcon className="text-foreground ml-auto size-4" />}
          </SelectItem>
        </SelectContent>
      </Select>
      {error && <p className="text-loss text-xs">{error}</p>}
    </div>
  );
}
