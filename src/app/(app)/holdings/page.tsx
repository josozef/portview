import type { Metadata } from "next";

import { HoldingsTable } from "@/components/holdings-table";
import { PageHeader } from "@/components/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { Card, CardContent } from "@/components/ui/card";
import { sampleHoldings } from "@/lib/data/sample";

export const metadata: Metadata = { title: "Holdings" };

export default function HoldingsPage() {
  return (
    <>
      <PageHeader title="Holdings" description="Current positions, derived from your transactions." />
      <SetupNotice />
      <Card>
        <CardContent>
          <HoldingsTable holdings={sampleHoldings} />
        </CardContent>
      </Card>
    </>
  );
}
