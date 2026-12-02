import { DashboardSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";

export default function Loading() {
  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your accounts." />
      <DashboardSkeleton />
    </>
  );
}
