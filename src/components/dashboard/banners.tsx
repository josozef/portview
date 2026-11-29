import { AlertTriangle, Info } from "lucide-react";
import Link from "next/link";

type Banner = { tone: "warning" | "info"; text: string; href?: string; action?: string };

export function Banners({
  connectionErrors,
  flowsNeedingReview,
  unpricedFlows,
  estimated,
}: {
  connectionErrors: string[];
  flowsNeedingReview: number;
  unpricedFlows: number;
  estimated: boolean;
}) {
  const banners: Banner[] = [];
  for (const error of connectionErrors) {
    banners.push({ tone: "warning", text: `Brokerage sync failed: ${error}`, href: "/settings", action: "Open settings" });
  }
  if (unpricedFlows) {
    banners.push({
      tone: "warning",
      text: `${unpricedFlows} ${unpricedFlows === 1 ? "transfer needs" : "transfers need"} a value. Returns over periods that include ${unpricedFlows === 1 ? "it" : "them"} are hidden.`,
      href: "/cash-flows",
      action: "Add values",
    });
  }
  if (flowsNeedingReview) {
    banners.push({
      tone: "info",
      text: `${flowsNeedingReview} ${flowsNeedingReview === 1 ? "cash flow needs" : "cash flows need"} review.`,
      href: "/cash-flows",
      action: "Review",
    });
  }
  if (estimated) {
    banners.push({ tone: "info", text: "Returns include estimated data (balance history from before the first sync, or a stale manual value)." });
  }
  if (!banners.length) return null;

  return (
    <div className="flex flex-col gap-2">
      {banners.map((b) => {
        const Icon = b.tone === "warning" ? AlertTriangle : Info;
        return (
          <div
            key={b.text}
            role={b.tone === "warning" ? "alert" : "status"}
            className="bg-card flex items-start gap-3 rounded-lg border px-4 py-3 text-sm"
          >
            <Icon className={b.tone === "warning" ? "text-loss mt-0.5 size-4 shrink-0" : "text-muted-foreground mt-0.5 size-4 shrink-0"} aria-hidden />
            <span className="flex-1">{b.text}</span>
            {b.href && (
              <Link href={b.href} className="font-medium underline underline-offset-4">
                {b.action}
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}
