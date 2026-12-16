"use client";

import { ChevronDown } from "lucide-react";
import { Collapsible } from "radix-ui";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const EVENT = "portsniper:collapse";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function readCollapsed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/** Collapsed or open, remembered in this browser under `storageKey`. Server render is always open. */
function useRememberedCollapse(storageKey: string): [boolean, (collapsed: boolean) => void] {
  const collapsed = useSyncExternalStore(
    subscribe,
    () => readCollapsed(storageKey),
    () => false,
  );
  const set = useCallback(
    (next: boolean) => {
      try {
        if (next) window.localStorage.setItem(storageKey, "1");
        else window.localStorage.removeItem(storageKey);
      } catch {
        // Storage blocked: nothing to remember, the event below still updates this tab.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [storageKey],
  );
  return [collapsed, set];
}

/**
 * A card whose body folds away under its header. `summary` stands in for the description
 * while collapsed; `persistent` stays mounted either way (e.g. a poller).
 */
export function CollapsibleCard({
  storageKey,
  title,
  description,
  summary,
  actions,
  persistent,
  children,
}: {
  storageKey: string;
  title: ReactNode;
  description: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  persistent?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useRememberedCollapse(storageKey);
  const open = !collapsed;
  return (
    <Collapsible.Root asChild open={open} onOpenChange={(o) => setCollapsed(!o)}>
      <Card>
        <CardHeader>
          <CardTitle>
            <Collapsible.Trigger className="flex items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              {title}
            </Collapsible.Trigger>
          </CardTitle>
          <CardDescription>{open || !summary ? description : summary}</CardDescription>
          <CardAction className="flex items-center gap-1">
            {actions}
            <Collapsible.Trigger asChild>
              <Button variant="ghost" size="icon" className="size-8" aria-label={open ? "Collapse" : "Expand"}>
                <ChevronDown className={cn("transition-transform", open ? "rotate-180" : undefined)} aria-hidden />
              </Button>
            </Collapsible.Trigger>
          </CardAction>
        </CardHeader>
        {persistent}
        <Collapsible.Content>{children}</Collapsible.Content>
      </Card>
    </Collapsible.Root>
  );
}
