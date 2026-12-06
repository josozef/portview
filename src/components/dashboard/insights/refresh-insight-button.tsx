"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { refreshInsight } from "@/app/(app)/dashboard/insight-actions";
import { Button } from "@/components/ui/button";

const MESSAGES = { cap: "Daily refresh limit reached.", off: "AI read is turned off.", auth: "Sign in again.", empty: "Nothing to assess yet." } as const;

export function RefreshInsightButton({ portfolio }: { portfolio: string | null }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2">
      {message && <span className="text-muted-foreground text-xs">{message}</span>}
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await refreshInsight(portfolio);
            setMessage(res.ok ? null : MESSAGES[res.reason ?? "off"]);
          })
        }
      >
        <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden />
        {pending ? "Refreshing…" : "Refresh"}
      </Button>
    </div>
  );
}

/** Reloads server data every 20 s for up to 5 minutes while a background rebuild is expected. */
export function PollWhilePending({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let n = 0;
    const id = setInterval(() => {
      if (++n > 15) return clearInterval(id);
      router.refresh();
    }, 20_000);
    return () => clearInterval(id);
  }, [active, router]);
  return null;
}
