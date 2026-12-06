import type { InsightView } from "@/lib/insights/refresh";
import { cn } from "@/lib/utils";

import { asOfDate, modelLabel } from "./format";

export const DISCLAIMER = "Insight, not financial advice.";

export function InsightFooter({ view, className }: { view: InsightView; className?: string }) {
  const parts = [asOfDate(view.generatedAt) && `As of ${asOfDate(view.generatedAt)}`, modelLabel(view.model), DISCLAIMER].filter(Boolean);
  return <p className={cn("text-muted-foreground text-xs", className)}>{parts.join(" · ")}</p>;
}
