import { Private } from "@/components/privacy/private";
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
          <CardTitle className="text-2xl tabular-nums"><Private>{formatCurrency(lastYear.received)}</Private></CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground text-xs">Paid into your accounts</CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>{thisYear.year}</CardDescription>
          <CardTitle className="text-2xl tabular-nums"><Private>{formatCurrency(thisYear.received + thisYear.projectedRest)}</Private></CardTitle>
        </CardHeader>
        <CardContent className="text-xs tabular-nums">
          <Private>{formatCurrency(thisYear.received)}</Private> received
          <span className="text-muted-foreground"> + <Private>{formatCurrency(thisYear.projectedRest)}</Private> est. remaining</span>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>{nextYear.year} est.</CardDescription>
          <CardTitle className="text-muted-foreground text-2xl tabular-nums"><Private>{formatCurrency(nextYear.projected)}</Private></CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground text-xs">At current shares and the last 12 months of payouts</CardContent>
      </Card>
    </div>
  );
}
