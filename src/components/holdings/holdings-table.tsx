
import { ClassSelect } from "@/components/holdings/class-select";
import { groupHeaderRow, stickyHeader, stickyHeaderContainer, stickyTable } from "@/components/holdings/sticky-header";
import { Private } from "@/components/privacy/private";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { sumOrNull } from "@/lib/holdings/groups";
import type { RowClass } from "@/lib/holdings/classes";
import type { HoldingRow } from "@/lib/holdings/rows";
import { NUMBER_MASK } from "@/lib/privacy/mode";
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

/** `mask` is set when the label is an account name, which privacy mode hides. */
export type GroupHeader<R = HoldingRow> = { key: string; label: string; mask?: string; detail: React.ReactNode; rows: R[] };

/** A group's label, hidden in privacy mode when it names an account. */
export function GroupLabel({ group }: { group: { label: string; mask?: string } }) {
  return group.mask ? <Private mask={group.mask}>{group.label}</Private> : <>{group.label}</>;
}

/** A holding with its asset class and sector, when they were loaded. */
export type ClassedHoldingRow = HoldingRow & { cls?: RowClass };

const money = (v: number | null) => (v === null ? "—" : formatCurrency(v));
/** A dollar amount that reveals position size, hidden in privacy mode. */
export const privateMoney = (v: number | null) => (v === null ? "—" : <Private>{formatCurrency(v)}</Private>);

function GroupHeaderRow({ group, showAccount }: { group: GroupHeader<ClassedHoldingRow>; showAccount: boolean }) {
  const mv = sumOrNull(group.rows.map((r) => r.marketValue));
  const cost = sumOrNull(group.rows.map((r) => r.costBasis));
  const unrealized = sumOrNull(group.rows.map((r) => r.unrealized));
  const weight = group.rows.reduce((s, r) => s + r.weight, 0);
  return (
    <TableRow className={groupHeaderRow}>
      <TableCell colSpan={showAccount ? 2 : 1}>
        <GroupLabel group={group} />
        {group.detail && <span className="text-muted-foreground ml-2 text-xs font-normal tabular-nums">{group.detail}</span>}
      </TableCell>
      <TableCell colSpan={4} />
      <TableCell className="text-right tabular-nums">{privateMoney(mv)}</TableCell>
      <TableCell className="text-right tabular-nums">{privateMoney(cost)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", tone(unrealized))}>{privateMoney(unrealized)}</TableCell>
      <TableCell className="text-right tabular-nums">{formatPercent(weight).replace("+", "")}</TableCell>
    </TableRow>
  );
}

function SectorCell({ cls }: { cls?: RowClass }) {
  if (!cls?.sector) return <TableCell className="text-muted-foreground">—</TableCell>;
  return (
    <TableCell className={cn("max-w-44 truncate", cls.sectorDetail && "text-muted-foreground")} title={cls.sectorDetail ?? undefined}>
      {cls.sector}
    </TableCell>
  );
}

function HoldingRowCells({ r, showAccount }: { r: ClassedHoldingRow; showAccount: boolean }) {
  return (
    <TableRow>
      <TableCell>
        <Instrument row={r} />
      </TableCell>
      {showAccount && (
        <TableCell className="text-muted-foreground">
          <Private mask={r.accountMask}>{r.accountName}</Private>
        </TableCell>
      )}
      <TableCell className="py-1">{r.cls ? <ClassSelect cls={r.cls} /> : <span className="text-muted-foreground">—</span>}</TableCell>
      <SectorCell cls={r.cls} />
      <TableCell className={cn("text-right tabular-nums", r.units < 0 && "text-loss")}>
        <Private mask={NUMBER_MASK}>{units.format(r.units)}</Private>
      </TableCell>
      <TableCell className="text-right tabular-nums">{money(r.price)}</TableCell>
      <TableCell className="text-right tabular-nums">{privateMoney(r.marketValue)}</TableCell>
      <TableCell className="text-right tabular-nums">{privateMoney(r.costBasis)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", tone(r.unrealized))}>
        {privateMoney(r.unrealized)}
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
  groups: GroupHeader<ClassedHoldingRow>[];
  showAccount: boolean;
  showGroupHeaders: boolean;
}) {
  const columns = showAccount ? 10 : 9;
  return (
    <Table className={stickyTable} containerClassName={stickyHeaderContainer}>
      <TableHeader className={stickyHeader}>
        <TableRow>
          <TableHead>Holding</TableHead>
          {showAccount && <TableHead>Account</TableHead>}
          <TableHead>Class</TableHead>
          <TableHead>Sector</TableHead>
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
