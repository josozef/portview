import Link from "next/link";

import { GroupLabel, Instrument, privateMoney, type GroupHeader } from "@/components/holdings/holdings-table";
import { Private } from "@/components/privacy/private";
import { groupHeaderRow, stickyHeader, stickyHeaderContainer, stickyTable } from "@/components/holdings/sticky-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DividendRow, DividendSort } from "@/lib/dividends/compute";
import { sumOrNull } from "@/lib/holdings/groups";
import { NUMBER_MASK } from "@/lib/privacy/mode";
import { cn, formatCurrency } from "@/lib/utils";

const units = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const pct = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v: number | null) => (v === null ? "—" : formatCurrency(v));
const percent = (v: number | null) => (v === null ? "—" : pct.format(v));

function SortHead({ label, sort, active, href }: { label: string; sort: DividendSort; active: DividendSort; href: (s: DividendSort) => string }) {
  return (
    <TableHead className="text-right">
      <Link href={href(sort)} className={cn("hover:text-foreground", active === sort && "text-foreground font-semibold")}>
        {label}
        {active === sort && " ↓"}
      </Link>
    </TableHead>
  );
}

export function DividendsTable({
  groups,
  showAccount,
  showGroupHeaders,
  sort,
  sortHref,
}: {
  groups: GroupHeader<DividendRow>[];
  showAccount: boolean;
  showGroupHeaders: boolean;
  sort: DividendSort;
  sortHref: (s: DividendSort) => string;
}) {
  const columns = showAccount ? 10 : 9;
  return (
    <Table className={stickyTable} containerClassName={stickyHeaderContainer}>
      <TableHeader className={stickyHeader}>
        <TableRow>
          <TableHead>Holding</TableHead>
          {showAccount && <TableHead>Account</TableHead>}
          <TableHead className="text-right">Shares</TableHead>
          <TableHead className="text-right">Price</TableHead>
          <TableHead className="text-right">Annual div/share</TableHead>
          <TableHead>Frequency</TableHead>
          <SortHead label="Yield" sort="yield" active={sort} href={sortHref} />
          <SortHead label="Yield on cost" sort="yoc" active={sort} href={sortHref} />
          <SortHead label="Est. annual income" sort="income" active={sort} href={sortHref} />
          <TableHead className="text-right">Received (12 mo)</TableHead>
        </TableRow>
      </TableHeader>
      {groups.map((g) => (
        <TableBody key={g.key}>
          {showGroupHeaders && (
            <TableRow className={groupHeaderRow}>
              <TableCell colSpan={showAccount ? 2 : 1}>
                <GroupLabel group={g} />
                {g.detail && <span className="text-muted-foreground ml-2 text-xs font-normal tabular-nums">{g.detail}</span>}
              </TableCell>
              <TableCell colSpan={6} />
              <TableCell className="text-muted-foreground text-right tabular-nums">{privateMoney(sumOrNull(g.rows.map((r) => r.estAnnualIncome)))}</TableCell>
              <TableCell className="text-right tabular-nums">{privateMoney(g.rows.reduce((s, r) => s + r.received12m, 0))}</TableCell>
            </TableRow>
          )}
          {g.rows.length ? (
            g.rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Instrument row={r} />
                </TableCell>
                {showAccount && (
                  <TableCell className="text-muted-foreground">
                    <Private mask={r.accountMask}>{r.accountName}</Private>
                  </TableCell>
                )}
                <TableCell className="text-right tabular-nums">
                  <Private mask={NUMBER_MASK}>{units.format(r.units)}</Private>
                </TableCell>
                <TableCell className="text-right tabular-nums">{money(r.price)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(r.annualPerShare)}</TableCell>
                <TableCell className="text-muted-foreground">{r.frequency ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{percent(r.yield)}</TableCell>
                <TableCell className="text-right tabular-nums">{percent(r.yieldOnCost)}</TableCell>
                <TableCell className="text-muted-foreground text-right tabular-nums">{privateMoney(r.estAnnualIncome)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.received12m ? privateMoney(r.received12m) : "—"}</TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={columns} className="text-muted-foreground text-sm">
                No dividend-paying positions.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      ))}
    </Table>
  );
}
