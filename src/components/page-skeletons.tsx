import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Placeholders shown while a page's data loads, shaped like the page they stand in for. */

function Lines({ rows, className = "h-8" }: { rows: number; className?: string }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={className} />
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <CardHeader className="gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-36" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent>
          <Skeleton className="h-72 w-full" />
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Lines rows={4} />
        </CardContent>
      </Card>
    </div>
  );
}

export function HoldingsSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-8 w-96 max-w-full" />
      </div>
      <Card>
        <CardContent>
          <Lines rows={10} className="h-9" />
        </CardContent>
      </Card>
    </div>
  );
}

export function CardsSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading">
      {Array.from({ length: cards }, (_, i) => (
        <Card key={i}>
          <CardHeader className="gap-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </CardHeader>
          <CardContent>
            <Lines rows={3} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
