import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DashboardReturns } from "@/lib/dashboard/compute";
import type { BenchmarkColumn } from "@/lib/dashboard/load";
import { cn, formatPercent } from "@/lib/utils";

function Pct({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  return <span className={cn(value > 0 && "text-gain", value < 0 && "text-loss")}>{formatPercent(value)}</span>;
}

/** Periods as rows; the portfolio and each benchmark as columns over the same dates. */
export function ReturnsTable({ returns, benchmarks }: { returns: DashboardReturns; benchmarks: BenchmarkColumn[] }) {
  const rows = [
    { label: "YTD", period: returns.ytd, bench: (b: BenchmarkColumn) => b.ytd },
    { label: "Since start", period: returns.sinceStart, bench: (b: BenchmarkColumn) => b.sinceStart },
  ];
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Period</TableHead>
            <TableHead className="text-right">Portfolio</TableHead>
            {benchmarks.map((b) => (
              <TableHead key={b.id} className="text-right">
                {b.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ label, period, bench }) => (
            <TableRow key={label}>
              <TableCell>
                <div>{label}</div>
                {period && (
                  <div className="text-muted-foreground text-xs">
                    {period.start} to {period.end}
                    {period.estimated ? " · estimated" : ""}
                  </div>
                )}
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {period?.incomplete ? <span className="text-muted-foreground">Needs a value</span> : <Pct value={period?.twr ?? null} />}
              </TableCell>
              {benchmarks.map((b) => (
                <TableCell key={b.id} className="text-right tabular-nums">
                  <Pct value={bench(b)} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
