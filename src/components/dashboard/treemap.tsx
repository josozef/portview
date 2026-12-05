import { rampStep } from "@/lib/charts/ramp";
import { squarify } from "@/lib/charts/squarify";
import { cn } from "@/lib/utils";

export type TreemapItem = { key: string; label: string; value: number; primary: string; secondary?: string; title: string };

const BOX_W = 800;

/** Static treemap shaded by size on the logo-green ramp; each tile names itself (and has a hover title). */
export function Treemap({ items, height = 280 }: { items: TreemapItem[]; height?: number }) {
  const tiles = squarify(items, BOX_W, height);
  const max = Math.max(...items.map((i) => i.value), 0);
  return (
    <div className="relative w-full" style={{ aspectRatio: `${BOX_W} / ${height}` }} role="img" aria-label={items.map((i) => i.title).join("; ")}>
      {tiles.map((t) => {
        const shade = rampStep(t.value, max);
        const showLabel = t.w > 10 && t.h > 15;
        const showSub = t.w > 13 && t.h > 24;
        return (
          <div key={t.key} title={t.title} className="absolute p-px" style={{ left: `${t.x}%`, top: `${t.y}%`, width: `${t.w}%`, height: `${t.h}%` }}>
            <div className={cn("flex size-full flex-col overflow-hidden rounded px-2.5 py-2 text-[13px]")} style={{ background: shade.bg, color: shade.fg }}>
              {showLabel && (
                <>
                  <span className="truncate font-semibold">{t.label}</span>
                  <span className="tabular-nums">{t.primary}</span>
                </>
              )}
              {showSub && t.secondary && <span className="truncate text-[11px] tabular-nums opacity-90">{t.secondary}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
