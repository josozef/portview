import type { LookThrough } from "@/lib/lookthrough/compute";

import { EquityStyleCard, RegionExposureCard, SectorExposureCard, TopExposuresCard } from "./look-through-cards";

/** The four look-through cards that follow Asset allocation on the dashboard. */
export function LookThroughGrid({ lt, totalValue }: { lt: LookThrough; totalValue: number }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SectorExposureCard lt={lt} />
      <div className="flex flex-col gap-4">
        <EquityStyleCard lt={lt} totalValue={totalValue} />
        <RegionExposureCard lt={lt} />
      </div>
      <div className="lg:col-span-2">
        <TopExposuresCard lt={lt} totalValue={totalValue} />
      </div>
    </div>
  );
}
