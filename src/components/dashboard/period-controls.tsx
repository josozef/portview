import { SegmentedLinks } from "@/components/segmented-links";
import { UrlSelect } from "@/components/url-select";
import { BENCHMARKS } from "@/lib/market/benchmarks";
import { PERIOD_LABEL, type Period } from "@/lib/dashboard/performance";

/** Period switch and benchmark picker; state lives in the URL. */
export function PeriodControls({
  periods,
  period,
  benchmarkId,
  hrefFor,
}: {
  periods: Period[];
  period: Period;
  benchmarkId: string;
  hrefFor: (patch: { range?: Period; vs?: string }) => string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedLinks label="Period" options={periods.map((p) => ({ href: hrefFor({ range: p }), label: PERIOD_LABEL[p], active: p === period }))} />
      <UrlSelect label="vs" value={benchmarkId} options={BENCHMARKS.map((b) => ({ value: b.id, label: b.label, href: hrefFor({ vs: b.id }) }))} />
    </div>
  );
}
