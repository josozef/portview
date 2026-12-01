import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { YearTotals } from "@/lib/dividends/compute";
import { formatCurrency } from "@/lib/utils";

export function DividendSummary({ totals }: { totals: YearTotals }) {
  const { lastYear, thisYear, nextYear } = totals;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card>
        <CardHeader>
          <CardDescription>{lastYear.year} received</CardDescription>
          <CardTitle className="text-2xl tabular-nums">{formatCurrency(lastYear.received)}</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground text-xs">Paid into your accounts</CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>{thisYear.year}</CardDescription>
          <CardTitle className="text-2xl tabular-nums">{formatCurrency(thisYear.received + thisYear.projectedRest)}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs tabular-nums">
          {formatCurrency(thisYear.received)} received
          <span className="text-muted-foreground"> + {formatCurrency(thisYear.projectedRest)} est. remaining</span>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>{nextYear.year} est.</CardDescription>
          <CardTitle className="text-muted-foreground text-2xl tabular-nums">{formatCurrency(nextYear.projected)}</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground text-xs">At current shares and the last 12 months of payouts</CardContent>
      </Card>
    </div>
  );
}
