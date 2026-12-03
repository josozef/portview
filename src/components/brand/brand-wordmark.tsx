import { cn } from "@/lib/utils";

import { BrandMark } from "./brand-mark";

/** Logo mark plus the "PortSniper" name set in Fraunces. */
export function BrandWordmark({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandMark className={cn("size-8", markClassName)} />
      <span
        className="font-brand text-[1.35em] leading-none font-semibold tracking-tight"
        style={{ fontVariationSettings: '"SOFT" 50, "WONK" 1, "opsz" 72' }}
      >
        PortSniper
      </span>
    </span>
  );
}
