import type { Metadata } from "next";
import { Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { sampleTransactions } from "@/lib/data/sample";
import { formatCurrency } from "@/lib/utils";

export const metadata: Metadata = { title: "Transactions" };

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export default function TransactionsPage() {
  return (
    <>
      <PageHeader title="Transactions" description="Every buy, sell, dividend and cash movement.">
        <Button disabled>
          <Plus /> Add transaction
        </Button>
      </PageHeader>
      <SetupNotice />
      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Symbol</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sampleTransactions.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{dateFormat.format(new Date(t.executed_at))}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {t.type}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-medium">{t.symbol ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{t.quantity || "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {t.price ? formatCurrency(t.price, t.currency) : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {t.quantity && t.price
                      ? formatCurrency(t.quantity * t.price + t.fees, t.currency)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{t.notes}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
