import { cn } from "@/lib/utils";

export const BRAND_NAVY = "#0d1f3c";
export const BRAND_TEAL = "#1ef2c1";

/**
 * The PortSniper mark: a crosshair over a candlestick chart with a trend line.
 * Hand-traced SVG of the logo artwork so it stays crisp at any size.
 */
export function BrandMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 720 720"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <g stroke={BRAND_NAVY} strokeLinecap="round" strokeWidth="22" fill="none">
        <path d="M360 70v60M360 590v60M70 360h60M590 360h60" />
        <circle cx="360" cy="360" r="212" />
      </g>
      <circle cx="360" cy="360" r="188" fill={BRAND_NAVY} />
      <g fill="#fff">
        <rect x="262" y="272" width="16" height="248" rx="8" />
        <rect x="228" y="318" width="84" height="132" rx="8" />
        <rect x="352" y="224" width="16" height="206" rx="8" />
        <rect x="318" y="290" width="84" height="104" rx="8" />
        <rect x="442" y="168" width="16" height="316" rx="8" />
        <rect x="408" y="244" width="84" height="196" rx="8" />
      </g>
      <path
        d="M200 452C232 392 282 376 360 374S476 338 514 258"
        stroke={BRAND_TEAL}
        strokeWidth="24"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
