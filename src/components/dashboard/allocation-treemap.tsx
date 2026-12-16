"use client";

import Link from "next/link";
import { useState } from "react";

import { treemapSlices, type ExposureSlice, type ExposureSummary } from "@/lib/allocation/exposure";
import { CLASS_LABEL, classLabel } from "@/lib/allocation/taxonomy";
import { rampStep } from "@/lib/charts/ramp";
import { squarify } from "@/lib/charts/squarify";
import { Private } from "@/components/privacy/private";
import { MONEY_MASK } from "@/lib/privacy/mode";
import { usePrivacy } from "@/lib/privacy/use-privacy";
import { cn, formatCurrency } from "@/lib/utils";

import { tileLines, useRenderedWidth } from "./use-rendered-width";

const pct = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

type TileItem = { key: string; value: number; slice: ExposureSlice };

const BOX_W = 800;
const BOX_H = 340;

/** Long exposure by asset class and sub-class, plus cash, as a treemap; shorts listed below. */
export function AllocationTreemap({ exposure }: { exposure: ExposureSummary }) {
  const [hover, setHover] = useState<string | null>(null);
  const [boxRef, width] = useRenderedWidth<HTMLDivElement>();
  const hidden = usePrivacy();
  const { tiles: slices, negativeCash } = treemapSlices(exposure);
  if (!slices.length && !exposure.short.length && !negativeCash) return <p className="text-muted-foreground text-sm">No positions yet.</p>;

  const items: TileItem[] = slices.map((slice) => ({
    key: `${slice.assetClass}:${slice.subClass ?? ""}`,
    value: slice.value,
    slice,
  }));
  const tiles = squarify(items, BOX_W, BOX_H);
  const maxValue = Math.max(...slices.map((sl) => sl.value), 0);
  const active = tiles.find((t) => t.key === hover) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {slices.length > 0 && (
        <div ref={boxRef} className="relative w-full" style={{ aspectRatio: `${BOX_W} / ${BOX_H}` }} onPointerLeave={() => setHover(null)}>
          {tiles.map((t) => {
            const label = classLabel(t.slice.assetClass, t.slice.subClass);
            const title = `${t.slice.subClass ? `${CLASS_LABEL[t.slice.assetClass]} · ` : ""}${label}: ${pct.format(t.slice.pct)} · ${hidden ? MONEY_MASK : formatCurrency(t.slice.value)}`;
            const scale = width / BOX_W;
            const lines = width ? tileLines((t.w / 100) * BOX_W * scale, (t.h / 100) * BOX_H * scale) : 0;
            const shade = rampStep(t.slice.value, maxValue);
            return (
              <div
                key={t.key}
                tabIndex={0}
                aria-label={title}
                onPointerEnter={() => setHover(t.key)}
                onFocus={() => setHover(t.key)}
                onBlur={() => setHover(null)}
                className="absolute p-px text-left outline-none"
                style={{ left: `${t.x}%`, top: `${t.y}%`, width: `${t.w}%`, height: `${t.h}%` }}
              >
                <span
                  className={cn(
                    "flex size-full flex-col items-start overflow-hidden rounded px-2.5 py-2 text-[13px] leading-[18px]",
                    hover === t.key && "outline-foreground outline-2 -outline-offset-2",
                  )}
                  style={{ background: shade.bg, color: shade.fg }}
                >
                  {lines >= 1 && <span className="w-full truncate font-semibold">{label}</span>}
                  {lines >= 2 && <span className="tabular-nums">{pct.format(t.slice.pct)}</span>}
                  {lines >= 3 && <span className="text-[11px] tabular-nums opacity-90">
                      <Private>{formatCurrency(t.slice.value)}</Private>
                    </span>}
                </span>
              </div>
            );
          })}
          {active && <HoverCard tile={active} totalValue={exposure.totalValue} />}
        </div>
      )}

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {slices.map((sl) => (
          <li key={`${sl.assetClass}:${sl.subClass ?? ""}`} className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sm" style={{ background: rampStep(sl.value, maxValue).bg }} aria-hidden />
            {classLabel(sl.assetClass, sl.subClass)}
            <span className="text-muted-foreground tabular-nums">{pct.format(sl.pct)}</span>
          </li>
        ))}
      </ul>


      {(exposure.short.length > 0 || negativeCash) && (
        <div className="text-sm">
          <p className="text-muted-foreground mb-1 text-xs font-medium uppercase">Short</p>
          <ul className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            {exposure.short.map((s) => (
              <li key={`${s.assetClass}:${s.subClass ?? ""}`} className="contents" title={s.items.map((i) => i.symbol).join(", ")}>
                <span>{s.subClass ? `${CLASS_LABEL[s.assetClass]} · ${classLabel(s.assetClass, s.subClass)}` : CLASS_LABEL[s.assetClass]}</span>
                <span className="text-loss text-right tabular-nums">
                  {pct.format(s.pct)} · <Private>{formatCurrency(s.value)}</Private>
                </span>
              </li>
            ))}
            {negativeCash && (
              <li className="contents">
                <span>Margin (negative cash)</span>
                <span className="text-loss text-right tabular-nums">
                  {pct.format(negativeCash.pct)} · <Private>{formatCurrency(negativeCash.value)}</Private>
                </span>
              </li>
            )}
          </ul>
        </div>
      )}

      {exposure.commodityLinkedPct > 0 && (
        <p className="text-muted-foreground text-xs">Commodity-linked equities (miners): {pct.format(exposure.commodityLinkedPct)} of total value.</p>
      )}
      {exposure.autoClassified.length > 0 && (
        <p className="text-muted-foreground text-xs">
          {exposure.autoClassified.length === 1 ? "1 holding was" : `${exposure.autoClassified.length} holdings were`} classified automatically or not
          at all
          {exposure.unclassifiedPct !== 0 && ` (${pct.format(exposure.unclassifiedPct)} of total value unclassified)`}.{" "}
          <Link href="/holdings?class=missing" className="underline underline-offset-2">
            Classify symbols
          </Link>
        </p>
      )}
    </div>
  );
}

const MAX_HOLDINGS = 8;

/** The hovered tile's share, value and holdings, beside the tile (same card as the sector chart). */
function HoverCard({ tile, totalValue }: { tile: { x: number; y: number; w: number; h: number; slice: ExposureSlice }; totalValue: number }) {
  const { slice } = tile;
  const holdings = [...slice.items].sort((a, b) => b.value - a.value);
  return (
    <div
      role="tooltip"
      className="bg-popover text-popover-foreground pointer-events-none absolute z-10 w-64 rounded-md border p-3 text-sm shadow-md"
      style={{
        ...(tile.x + tile.w / 2 > 50 ? { right: `${100 - tile.x}%` } : { left: `${tile.x + tile.w}%` }),
        ...(tile.y + tile.h / 2 > 50 ? { bottom: `${100 - tile.y - tile.h}%` } : { top: `${tile.y}%` }),
        marginInline: 6,
      }}
    >
      <p className="font-medium">
        {slice.subClass ? `${CLASS_LABEL[slice.assetClass]} · ` : ""}
        {classLabel(slice.assetClass, slice.subClass)}
      </p>
      <p className="text-muted-foreground mb-2 tabular-nums">
        {pct.format(slice.pct)} · <Private>{formatCurrency(slice.value)}</Private>
      </p>
      {holdings.length > 0 && (
        <ul className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t pt-2">
          {holdings.slice(0, MAX_HOLDINGS).map((it) => (
            <li key={it.symbol} className="contents">
              <span className="truncate">{it.symbol}</span>
              <span className="text-right tabular-nums">
                {pct.format(totalValue > 0 ? it.value / totalValue : 0)}
                <span className="text-muted-foreground">
                  {" "}
                  · <Private>{formatCurrency(it.value)}</Private>
                </span>
              </span>
            </li>
          ))}
          {holdings.length > MAX_HOLDINGS && <li className="text-muted-foreground col-span-2 text-xs">+{holdings.length - MAX_HOLDINGS} more</li>}
        </ul>
      )}
    </div>
  );
}
