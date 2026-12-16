"use client";

import { useState } from "react";

import { rampStep } from "@/lib/charts/ramp";
import { squarify } from "@/lib/charts/squarify";
import { Private } from "@/components/privacy/private";
import { usePrivacy } from "@/lib/privacy/use-privacy";
import { cn } from "@/lib/utils";

import { tileLines, useRenderedWidth } from "./use-rendered-width";

/** `private` rows (dollar amounts) are masked in privacy mode. */
export type TreemapDetail = { label: string; value: string; tone?: "gain" | "loss"; private?: boolean };
export type TreemapItem = {
  key: string;
  label: string;
  value: number;
  primary: string;
  secondary?: string;
  title: string;
  /** The title without dollar amounts, used in privacy mode. */
  privateTitle?: string;
  /** Rows of the hover card. */
  details?: TreemapDetail[];
};

const BOX_W = 800;

/**
 * Treemap shaded by size on the logo-green ramp. Each tile shows as many text lines as fit, and
 * hovering (or focusing) any tile, however small, opens a card with its details.
 */
export function Treemap({ items, height = 340 }: { items: TreemapItem[]; height?: number }) {
  const [ref, width] = useRenderedWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const hidden = usePrivacy();
  const tiles = squarify(items, BOX_W, height);
  const max = Math.max(...items.map((i) => i.value), 0);
  const scale = width ? width / BOX_W : 0;
  const active = tiles.find((t) => t.key === hover) ?? null;

  return (
    <div ref={ref} className="relative w-full" style={{ aspectRatio: `${BOX_W} / ${height}` }} onPointerLeave={() => setHover(null)}>
      {tiles.map((t) => {
        const shade = rampStep(t.value, max);
        const lines = scale ? tileLines((t.w / 100) * BOX_W * scale, (t.h / 100) * height * scale) : 0;
        return (
          <div
            key={t.key}
            tabIndex={0}
            aria-label={hidden ? (t.privateTitle ?? t.title) : t.title}
            onPointerEnter={() => setHover(t.key)}
            onFocus={() => setHover(t.key)}
            onBlur={() => setHover(null)}
            className="absolute p-px outline-none"
            style={{ left: `${t.x}%`, top: `${t.y}%`, width: `${t.w}%`, height: `${t.h}%` }}
          >
            <div
              className={cn("flex size-full flex-col overflow-hidden rounded px-2.5 py-2 text-[13px] leading-[18px]", hover === t.key && "outline-foreground outline-2 -outline-offset-2")}
              style={{ background: shade.bg, color: shade.fg }}
            >
              {lines >= 1 && <span className="truncate font-semibold">{t.label}</span>}
              {lines >= 2 && <span className="truncate tabular-nums">{t.primary}</span>}
              {lines >= 3 && t.secondary && <span className="truncate text-[11px] tabular-nums opacity-90">{t.secondary}</span>}
            </div>
          </div>
        );
      })}
      {active && (
        <div
          className="bg-popover text-popover-foreground pointer-events-none absolute z-10 w-56 rounded-md border p-3 text-sm shadow-md"
          style={{
            ...(active.x + active.w / 2 > 50 ? { right: `${100 - active.x}%` } : { left: `${active.x + active.w}%` }),
            ...(active.y + active.h / 2 > 50 ? { bottom: `${100 - active.y - active.h}%` } : { top: `${active.y}%` }),
            marginInline: 6,
          }}
          role="tooltip"
        >
          <p className="mb-2 font-medium">{active.label}</p>
          <ul className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            {(active.details ?? [{ label: "Share", value: active.primary }]).map((d) => (
              <li key={d.label} className="contents">
                <span className="text-muted-foreground">{d.label}</span>
                <span className={cn("text-right tabular-nums", d.tone === "gain" && "text-gain", d.tone === "loss" && "text-loss")}>
                  {d.private ? <Private>{d.value}</Private> : d.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
