import { Sparkles } from "lucide-react";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { InsightView } from "@/lib/insights/refresh";

import { asOfDate, awaitingUpdate } from "./format";
import { InsightFooter } from "./insight-footer";
import { PollWhilePending, RefreshInsightButton } from "./refresh-insight-button";

/** The AI's read of the whole portfolio: the philosophy it expresses and how it scores. */
export function PortfolioReadCard({ view, portfolio }: { view: InsightView; portfolio: string | null }) {
  if (view.state === "off") return null;
  const c = view.content;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="text-primary size-4" aria-hidden />
          Portfolio read
        </CardTitle>
        <CardDescription>What these holdings say about the investor behind them, and how they compare.</CardDescription>
        {view.state !== "empty" && (
          <CardAction>
            <RefreshInsightButton portfolio={portfolio} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <PollWhilePending active={awaitingUpdate(view)} />
        {view.state === "empty" && <p className="text-muted-foreground text-sm">Add holdings to get a portfolio read.</p>}
        {!c && view.state === "pending" && (
          <div className="flex flex-col gap-2" aria-busy>
            <p className="text-muted-foreground text-sm">Writing your portfolio read. This takes about a minute.</p>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        )}
        {!c && view.state === "failed" && <p className="text-muted-foreground text-sm">The portfolio read couldn&apos;t be written. Try Refresh.</p>}
        {c && (
          <>
            <p className="text-base font-medium">{c.headline}</p>
            <div className="grid gap-6 lg:grid-cols-5">
              <div className="flex flex-col gap-2 lg:col-span-3">
                <h3 className="text-sm font-medium">Philosophy</h3>
                {c.philosophy.split(/\n{2,}/).map((p, i) => (
                  <p key={i} className="text-sm leading-relaxed">
                    {p}
                  </p>
                ))}
                {c.tactical.length > 0 && (
                  <>
                    <h3 className="mt-2 text-sm font-medium">Recent tilts</h3>
                    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
                      {c.tactical.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              <div className="flex flex-col gap-2 lg:col-span-2">
                <h3 className="text-sm font-medium">Scorecard</h3>
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
                  {c.scorecard.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
            {view.state === "failed" && <p className="text-muted-foreground text-xs">Couldn&apos;t refresh; showing the read from {asOfDate(view.generatedAt)}.</p>}
            {view.state === "ready" && view.stale && <p className="text-muted-foreground text-xs">Your holdings changed; an updated read is being written.</p>}
            <InsightFooter view={view} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
