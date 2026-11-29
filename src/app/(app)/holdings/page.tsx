import type { Metadata } from "next";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SetupNotice } from "@/components/setup-notice";

export const metadata: Metadata = { title: "Holdings" };

export default function HoldingsPage() {
  return (
    <>
      <PageHeader title="Holdings" description="Current positions across your accounts." />
      <SetupNotice />
      <EmptyState />
    </>
  );
}
