"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { setAiInsights } from "./ai-actions";

export function AiInsightsToggle({ enabled }: { enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm">
        AI portfolio read is <span className="font-medium">{on ? "on" : "off"}</span>.
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await setAiInsights(!on);
            if (res.ok) setOn(!on);
            setError(res.error ?? null);
          })
        }
      >
        {on ? "Turn off" : "Turn on"}
      </Button>
      {error && <span className="text-loss text-xs">{error}</span>}
    </div>
  );
}
