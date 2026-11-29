import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { HoldingRow } from "@/lib/holdings/rows";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

const units = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const tone = (v: number | null) => (v === null || v === 0 ? undefined : v > 0 ? "text-gain" : "text-loss");

function Instrument({ row }: { row: HoldingRow }) {
  if (row.option) {
    const o = row.option;
    return (
      <div>
        <div className="font-medium">
          {o.underlying} {o.type === "call" ? "C" : o.type === "put" ? "P" : ""} {o.strike}
        </div>
        <div className="text-muted-foreground text-xs tabular-nums">
          exp {o.expiration} · {o.dte}d
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="font-medium">{row.symbol}</div>
      {row.description && <div className="text-muted-foreground max-w-56 truncate text-xs">{row.description}</div>}
    </div>
  );
}

export function HoldingsTable({ rows, showAccount }: { rows: HoldingRow[]; showAccount: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Holding</TableHead>
          {showAccount && <TableHead>Account</TableHead>}
          <TableHead className="text-right">Units</TableHead>
          <TableHead className="text-right">Price</TableHead>
          <TableHead className="text-right">Market value</TableHead>
          <TableHead className="text-right">Cost basis</TableHead>
          <TableHead className="text-right">Unrealized</TableHead>
          <TableHead className="text-right">Weight</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell>
              <Instrument row={r} />
            </TableCell>
            {showAccount && <TableCell className="text-muted-foreground">{r.accountName}</TableCell>}
            <TableCell className={cn("text-right tabular-nums", r.units < 0 && "text-loss")}>{units.format(r.units)}</TableCell>
            <TableCell className="text-right tabular-nums">{r.price === null ? "—" : formatCurrency(r.price)}</TableCell>
            <TableCell className="text-right tabular-nums">{r.marketValue === null ? "—" : formatCurrency(r.marketValue)}</TableCell>
            <TableCell className="text-right tabular-nums">{r.costBasis === null ? "—" : formatCurrency(r.costBasis)}</TableCell>
            <TableCell className={cn("text-right tabular-nums", tone(r.unrealized))}>
              {r.unrealized === null ? "—" : formatCurrency(r.unrealized)}
              {r.unrealizedPct !== null && <div className="text-xs">{formatPercent(r.unrealizedPct)}</div>}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatPercent(r.weight).replace("+", "")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
