"use client";

import Link from "next/link";
import { useState } from "react";

import {
  treemapSlices,
  type ExposureSlice,
  type ExposureSummary,
} from "@/lib/allocation/exposure";
import {
  CLASS_LABEL,
  classLabel,
  SUB_CLASSES,
  type ClassKey,
} from "@/lib/allocation/taxonomy";
import { squarify } from "@/lib/charts/squarify";
import { cn, formatCurrency } from "@/lib/utils";

const pct = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const CLASS_COLOR: Record<ClassKey, string> = {
  equities: "var(--chart-1)",
  bonds: "var(--chart-2)",
  commodities: "var(--chart-3)",
  currencies: "var(--chart-4)",
  other: "var(--chart-5)",
  unclassified: "var(--muted-foreground)",
  cash: "var(--muted-foreground)",
};

/** Class colour, lighter for each later sub-class, so a class's sub-classes read as one family. */
function tileColor(s: Pick<ExposureSlice, "assetClass" | "subClass">): string {
  const subs =
    s.assetClass === "commodities" || s.assetClass === "currencies"
      ? SUB_CLASSES[s.assetClass]
      : [];
  const index = s.subClass ? Math.max(0, subs.indexOf(s.subClass)) : 0;
  const strength =
    s.assetClass === "cash" || s.assetClass === "unclassified"
      ? 22
      : 52 - index * 8;
  return `color-mix(in oklch, ${CLASS_COLOR[s.assetClass]} ${strength}%, var(--background))`;
}

type TileItem = { key: string; value: number; slice: ExposureSlice };

const BOX_W = 800;
const BOX_H = 320;

/** Long exposure by asset class and sub-class, plus cash, as a treemap; shorts listed below. */
export function AllocationTreemap({ exposure }: { exposure: ExposureSummary }) {
  const [open, setOpen] = useState<string | null>(null);
  const { tiles: slices, negativeCash } = treemapSlices(exposure);
  if (!slices.length && !exposure.short.length && !negativeCash)
    return <p className="text-muted-foreground text-sm">No positions yet.</p>;

  const items: TileItem[] = slices.map((slice) => ({
    key: `${slice.assetClass}:${slice.subClass ?? ""}`,
    value: slice.value,
    slice,
  }));
  const tiles = squarify(items, BOX_W, BOX_H);
  const selected =
    slices.find((s) => `${s.assetClass}:${s.subClass ?? ""}` === open) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {slices.length > 0 && (
        <div
          className="relative w-full overflow-hidden rounded-md"
          style={{ aspectRatio: `${BOX_W} / ${BOX_H}` }}
        >
          {tiles.map((t) => {
            const label = classLabel(t.slice.assetClass, t.slice.subClass);
            const title = `${t.slice.subClass ? `${CLASS_LABEL[t.slice.assetClass]} · ` : ""}${label}: ${pct.format(t.slice.pct)} · ${formatCurrency(t.slice.value)}`;
            const big = t.w > 12 && t.h > 16;
            const clickable = t.slice.items.length > 0;
            return (
              <button
                key={t.key}
                type="button"
                title={title}
                aria-label={title}
                aria-pressed={open === t.key}
                disabled={!clickable}
                onClick={() => setOpen(open === t.key ? null : t.key)}
                className={cn(
                  "absolute flex flex-col items-start justify-start overflow-hidden border border-background p-2 text-left text-xs",
                  clickable && "hover:brightness-95 cursor-pointer",
                  open === t.key && "ring-2 ring-foreground ring-inset",
                )}
                style={{
                  left: `${t.x}%`,
                  top: `${t.y}%`,
                  width: `${t.w}%`,
                  height: `${t.h}%`,
                  background: tileColor(t.slice),
                }}
              >
                {big && (
                  <>
                    <span className="font-medium">{label}</span>
                    <span className="tabular-nums">
                      {pct.format(t.slice.pct)}
                    </span>
                    {t.h > 24 && (
                      <span className="tabular-nums opacity-75">
                        {formatCurrency(t.slice.value)}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>
      )}

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {slices.map((sl) => (
          <li
            key={`${sl.assetClass}:${sl.subClass ?? ""}`}
            className="flex items-center gap-1.5"
          >
            <span
              className="inline-block size-2.5 rounded-sm"
              style={{ background: tileColor(sl) }}
              aria-hidden
            />
            {classLabel(sl.assetClass, sl.subClass)}
            <span className="text-muted-foreground tabular-nums">
              {pct.format(sl.pct)}
            </span>
          </li>
        ))}
      </ul>

      {selected && (
        <div className="rounded-md border p-3 text-sm">
          <p className="mb-2 font-medium">
            {classLabel(selected.assetClass, selected.subClass)}
          </p>
          <ul className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            {selected.items.map((it) => (
              <li key={it.symbol} className="contents">
                <span className="truncate">{it.symbol}</span>
                <span className="text-right tabular-nums">
                  {pct.format(
                    exposure.totalValue > 0
                      ? it.value / exposure.totalValue
                      : 0,
                  )}
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatCurrency(it.value)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(exposure.short.length > 0 || negativeCash) && (
        <div className="text-sm">
          <p className="text-muted-foreground mb-1 text-xs font-medium uppercase">
            Short
          </p>
          <ul className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            {exposure.short.map((s) => (
              <li
                key={`${s.assetClass}:${s.subClass ?? ""}`}
                className="contents"
                title={s.items.map((i) => i.symbol).join(", ")}
              >
                <span>
                  {s.subClass
                    ? `${CLASS_LABEL[s.assetClass]} · ${classLabel(s.assetClass, s.subClass)}`
                    : CLASS_LABEL[s.assetClass]}
                </span>
                <span className="text-loss text-right tabular-nums">
                  {pct.format(s.pct)} · {formatCurrency(s.value)}
                </span>
              </li>
            ))}
            {negativeCash && (
              <li className="contents">
                <span>Margin (negative cash)</span>
                <span className="text-loss text-right tabular-nums">
                  {pct.format(negativeCash.pct)} ·{" "}
                  {formatCurrency(negativeCash.value)}
                </span>
              </li>
            )}
          </ul>
        </div>
      )}

      {exposure.commodityLinkedPct > 0 && (
        <p className="text-muted-foreground text-xs">
          Commodity-linked equities (miners):{" "}
          {pct.format(exposure.commodityLinkedPct)} of total value.
        </p>
      )}
      {exposure.autoClassified.length > 0 && (
        <p className="text-muted-foreground text-xs">
          {exposure.autoClassified.length === 1
            ? "1 holding was"
            : `${exposure.autoClassified.length} holdings were`}{" "}
          classified automatically or not at all
          {exposure.unclassifiedPct !== 0 &&
            ` (${pct.format(exposure.unclassifiedPct)} of total value unclassified)`}
          .{" "}
          <Link
            href="/settings#classify"
            className="underline underline-offset-2"
          >
            Classify symbols
          </Link>
        </p>
      )}
    </div>
  );
}
