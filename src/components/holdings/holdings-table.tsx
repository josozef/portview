
import { groupHeaderRow, stickyHeader, stickyHeaderContainer, stickyTable } from "@/components/holdings/sticky-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { sumOrNull } from "@/lib/holdings/groups";
import type { HoldingRow } from "@/lib/holdings/rows";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

const units = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const tone = (v: number | null) => (v === null || v === 0 ? undefined : v > 0 ? "text-gain" : "text-loss");

export function Instrument({ row }: { row: HoldingRow }) {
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

export type GroupHeader<R = HoldingRow> = { key: string; label: string; detail: string | null; rows: R[] };

const money = (v: number | null) => (v === null ? "—" : formatCurrency(v));

function GroupHeaderRow({ group, showAccount }: { group: GroupHeader; showAccount: boolean }) {
  const mv = sumOrNull(group.rows.map((r) => r.marketValue));
  const cost = sumOrNull(group.rows.map((r) => r.costBasis));
  const unrealized = sumOrNull(group.rows.map((r) => r.unrealized));
  const weight = group.rows.reduce((s, r) => s + r.weight, 0);
  return (
    <TableRow className={groupHeaderRow}>
      <TableCell colSpan={showAccount ? 2 : 1}>
        {group.label}
        {group.detail && <span className="text-muted-foreground ml-2 text-xs font-normal tabular-nums">{group.detail}</span>}
      </TableCell>
      <TableCell colSpan={2} />
      <TableCell className="text-right tabular-nums">{money(mv)}</TableCell>
      <TableCell className="text-right tabular-nums">{money(cost)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", tone(unrealized))}>{money(unrealized)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatPercent(weight).replace("+", "")}</TableCell>
    </TableRow>
  );
}

function HoldingRowCells({ r, showAccount }: { r: HoldingRow; showAccount: boolean }) {
  return (
    <TableRow>
      <TableCell>
        <Instrument row={r} />
      </TableCell>
      {showAccount && <TableCell className="text-muted-foreground">{r.accountName}</TableCell>}
      <TableCell className={cn("text-right tabular-nums", r.units < 0 && "text-loss")}>{units.format(r.units)}</TableCell>
      <TableCell className="text-right tabular-nums">{money(r.price)}</TableCell>
      <TableCell className="text-right tabular-nums">{money(r.marketValue)}</TableCell>
      <TableCell className="text-right tabular-nums">{money(r.costBasis)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", tone(r.unrealized))}>
        {money(r.unrealized)}
        {r.unrealizedPct !== null && <div className="text-xs">{formatPercent(r.unrealizedPct)}</div>}
      </TableCell>
      <TableCell className="text-right tabular-nums">{formatPercent(r.weight).replace("+", "")}</TableCell>
    </TableRow>
  );
}

export function HoldingsTable({
  groups,
  showAccount,
  showGroupHeaders,
}: {
  groups: GroupHeader[];
  showAccount: boolean;
  showGroupHeaders: boolean;
}) {
  const columns = showAccount ? 8 : 7;
  return (
    <Table className={stickyTable} containerClassName={stickyHeaderContainer}>
      <TableHeader className={stickyHeader}>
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
      {groups.map((g) => (
        <TableBody key={g.key}>
          {showGroupHeaders && <GroupHeaderRow group={g} showAccount={showAccount} />}
          {g.rows.length ? (
            g.rows.map((r) => <HoldingRowCells key={r.id} r={r} showAccount={showAccount} />)
          ) : (
            <TableRow>
              <TableCell colSpan={columns} className="text-muted-foreground text-sm">
                No positions.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      ))}
    </Table>
  );
}
