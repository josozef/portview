import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import type { Views } from "@/types/database";

export function HoldingsTable({ holdings }: { holdings: Views<"holdings">[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Symbol</TableHead>
          <TableHead>Class</TableHead>
          <TableHead className="text-right">Quantity</TableHead>
          <TableHead className="text-right">Avg cost</TableHead>
          <TableHead className="text-right">Price</TableHead>
          <TableHead className="text-right">Market value</TableHead>
          <TableHead className="text-right">Gain</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {holdings.map((h) => {
          const price = h.last_price ?? h.average_cost;
          const value = h.quantity * price;
          const gainPct = h.average_cost ? price / h.average_cost - 1 : 0;
          return (
            <TableRow key={`${h.portfolio_id}-${h.symbol}`}>
              <TableCell className="font-medium">{h.symbol}</TableCell>
              <TableCell>
                {h.asset_class && <Badge variant="secondary">{h.asset_class.replace("_", " ")}</Badge>}
              </TableCell>
              <TableCell className="text-right tabular-nums">{h.quantity}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(h.average_cost)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(price)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(value)}</TableCell>
              <TableCell
                className={cn("text-right tabular-nums", gainPct >= 0 ? "text-gain" : "text-loss")}
              >
                {formatPercent(gainPct)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
