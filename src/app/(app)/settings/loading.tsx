import { CardsSkeleton } from "@/components/page-skeletons";
import { PageHeader } from "@/components/page-header";

export default function Loading() {
  return (
    <>
      <PageHeader title="Settings" description="Connections and accounts." />
      <CardsSkeleton cards={3} />
    </>
  );
}
