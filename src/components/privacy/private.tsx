import { MONEY_MASK } from "@/lib/privacy/mode";
import { cn } from "@/lib/utils";

/**
 * A value hidden in privacy mode. Works in server and client components: the real value stays in
 * the page, and CSS (globals.css) swaps it for `mask` while <html> has `data-privacy`.
 */
export function Private({ children, mask = MONEY_MASK, className }: { children: React.ReactNode; mask?: string; className?: string }) {
  return (
    <span className={cn("private", className)} data-mask={mask}>
      <span className="private-value">{children}</span>
    </span>
  );
}
