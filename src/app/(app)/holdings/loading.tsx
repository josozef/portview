import { HoldingsSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";

export default function Loading() {
  return (
    <>
      <PageHeader title="Holdings" description="Current positions across your accounts." />
      <HoldingsSkeleton />
    </>
  );
}
