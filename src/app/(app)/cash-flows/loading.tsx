import { CardsSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";

export default function Loading() {
  return (
    <>
      <PageHeader title="Cash flows" description="Money in and out of your accounts, used to calculate returns." />
      <CardsSkeleton cards={3} />
    </>
  );
}
