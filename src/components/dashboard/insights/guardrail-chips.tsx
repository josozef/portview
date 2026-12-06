import { TriangleAlert, Info } from "lucide-react";

import type { GuardrailGap } from "@/lib/insights/guardrails";
import type { InsightView } from "@/lib/insights/refresh";
import { cn } from "@/lib/utils";

/** The app's own concentration and balance flags, each with the model's one-line explanation on hover. */
export function GuardrailChips({ view, kinds }: { view: InsightView | undefined; kinds: GuardrailGap["kind"][] }) {
  if (!view || view.state === "off") return null;
  const gaps = view.gaps.filter((g) => kinds.includes(g.kind));
  if (!gaps.length) return null;
  const explained = new Map((view.content?.guardrails ?? []).map((g) => [g.gapId, g]));
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Portfolio checks">
      {gaps.map((g) => {
        const e = explained.get(g.id);
        const Icon = g.severity === "warn" ? TriangleAlert : Info;
        return (
          <li key={g.id} className="group relative">
            <span
              tabIndex={0}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                g.severity === "warn" ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "text-muted-foreground",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {e?.title ?? fallbackTitle(g)}
            </span>
            {e && (
              <span
                role="tooltip"
                className="bg-popover text-popover-foreground invisible absolute top-full left-0 z-20 mt-1 w-72 rounded-md border p-3 text-xs shadow-md group-focus-within:visible group-hover:visible"
              >
                {e.detail}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

function fallbackTitle(g: GuardrailGap): string {
  switch (g.kind) {
    case "holding":
      return `${g.key} is ${pct(g.pct)} of the portfolio`;
    case "sector":
      return `${g.key} ${pct(g.pct)} vs ${pct(g.reference ?? 0)} in SPY`;
    case "class":
      return `${g.key} ${g.direction === "over" ? "overweight" : "underweight"}: ${pct(g.pct)}`;
    case "volatility":
      return g.direction === "risky" ? "More volatile than SPY" : "Far calmer than 60/40";
    case "beta":
      return g.direction === "risky" ? `Beta ${g.pct.toFixed(2)}` : `Low beta ${g.pct.toFixed(2)}`;
  }
}
