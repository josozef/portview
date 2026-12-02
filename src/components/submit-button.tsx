"use client";

import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

type Props = Omit<React.ComponentProps<typeof Button>, "type" | "asChild"> & {
  /** Shown instead of the label while the form's action runs, e.g. "Syncing…". */
  pendingLabel?: string;
  /** Shown for a moment after the action finishes, e.g. "Saved". Omit when the action redirects. */
  doneLabel?: string;
};

/** Submit button for a form with a server action: disabled with a spinner while it runs. */
export function SubmitButton({ children, pendingLabel, doneLabel, disabled, ...props }: Props) {
  // `pending` can come back undefined rather than false after a refresh; normalize it.
  const pending = useFormStatus().pending === true;
  const [done, setDone] = useState(false);
  const [wasPending, setWasPending] = useState(pending);

  // When the action finishes, show the confirmation (adjusting state during render, not in an effect).
  if (pending !== wasPending) {
    setWasPending(pending);
    if (pending) setDone(false);
    else if (wasPending && doneLabel) setDone(true);
  }

  // Clear it after a moment. Keyed on `done` alone, so if React re-runs effects
  // (dev, or a page kept mounted in the background) the timer simply restarts.
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(t);
  }, [done]);

  return (
    <Button type="submit" disabled={disabled || pending} aria-busy={pending || undefined} {...props}>
      {pending ? (
        <>
          <Loader2 className="animate-spin" aria-hidden />
          {pendingLabel ?? children}
        </>
      ) : done ? (
        <>
          <Check aria-hidden />
          {doneLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
