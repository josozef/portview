import { Sparkles } from "lucide-react";

import type { InsightView } from "@/lib/insights/refresh";

import { InsightFooter } from "./insight-footer";

/** A short AI note beside a card's own content. Renders nothing until there is content. */
export function InsightNote({ view, text }: { view: InsightView | undefined; text: (c: NonNullable<InsightView["content"]>) => string }) {
  if (!view?.content || view.state === "off") return null;
  return (
    <div className="bg-muted/40 flex flex-col gap-1 rounded-md border px-3 py-2">
      <p className="flex gap-2 text-sm">
        <Sparkles className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{text(view.content)}</span>
      </p>
      <InsightFooter view={view} className="pl-6" />
    </div>
  );
}
