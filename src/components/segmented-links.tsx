import Link from "next/link";

import { LinkPending } from "@/components/link-pending";
import { pendingLinkClass } from "@/components/link-pending-class";
import { cn } from "@/lib/utils";

export type SegmentOption = { href: string; label: string; active: boolean };

/** A row of links that behaves like a segmented control; state lives in the URL. */
export function SegmentedLinks({ label, options, className }: { label: string; options: SegmentOption[]; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap items-center gap-1", className)}>
      {options.map((o) => (
        <Link
          key={o.href + o.label}
          href={o.href}
          aria-current={o.active ? "page" : undefined}
          className={cn(
            "rounded-md px-2.5 py-1 text-sm",
            pendingLinkClass,
            o.active ? "bg-secondary text-secondary-foreground font-medium" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
          <LinkPending />
        </Link>
      ))}
    </div>
  );
}
