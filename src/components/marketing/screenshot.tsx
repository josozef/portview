import Image, { type StaticImageData } from "next/image";

import { cn } from "@/lib/utils";

import cashFlows from "./screenshots/cash-flows.png";
import dashboard from "./screenshots/dashboard.png";
import diversification from "./screenshots/diversification.png";
import dividends from "./screenshots/dividends.png";
import holdings from "./screenshots/holdings.png";
import insightPanel from "./screenshots/insight-panel.png";
import insights from "./screenshots/insights.png";
import lookThroughPanel from "./screenshots/look-through-panel.png";

/**
 * Screenshots of the real app with made-up data. Regenerate with scripts/capture-screenshots.mjs
 * after changing a screen (the demo data lives in src/lib/demo/data.ts).
 */
export const screenshots = { dashboard, diversification, insights, holdings, dividends, cashFlows, lookThroughPanel, insightPanel } satisfies Record<string, StaticImageData>;

/** A screenshot in a simple browser window. `crop` (an aspect ratio) shows only the top of a tall image; `eager` for the one above the fold. */
export function Screenshot({
  src,
  alt,
  crop,
  eager,
  sizes = "(min-width: 1024px) 640px, 100vw",
  className,
}: {
  src: StaticImageData;
  alt: string;
  crop?: string;
  eager?: boolean;
  sizes?: string;
  className?: string;
}) {
  return (
    <figure className={cn("bg-card overflow-hidden rounded-xl border shadow-xl shadow-black/5", className)}>
      <div className="bg-muted/60 flex items-center gap-1.5 border-b px-3 py-2" aria-hidden>
        <span className="size-2.5 rounded-full bg-black/10" />
        <span className="size-2.5 rounded-full bg-black/10" />
        <span className="size-2.5 rounded-full bg-black/10" />
        <span className="bg-background text-muted-foreground ml-3 hidden rounded px-2 py-0.5 text-[11px] sm:block">portsniper.com</span>
      </div>
      <div className={cn("relative", crop && "overflow-hidden")} style={crop ? { aspectRatio: crop } : undefined}>
        <Image
          src={src}
          alt={alt}
          sizes={sizes}
          loading={eager ? "eager" : undefined}
          fetchPriority={eager ? "high" : undefined}
          placeholder="blur"
          className={cn("block h-auto w-full", crop && "absolute inset-x-0 top-0")}
        />
      </div>
    </figure>
  );
}
