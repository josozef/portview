import { choiceValue } from "@/lib/allocation/class-input";
import { classKeyFor, type ClassLookup } from "@/lib/allocation/classify";
import { CLASS_LABEL, SUB_CLASS_LABEL, type ClassKey } from "@/lib/allocation/taxonomy";
import { sectorName } from "@/lib/lookthrough/compute";
import type { AssetClass, PositionKind, SubClass } from "@/types/database";

/** "Commodities · Energy", or just "Equities". */
const fullLabel = (c: ClassKey, s: SubClass | null) => (s ? `${CLASS_LABEL[c]} · ${SUB_CLASS_LABEL[s]}` : CLASS_LABEL[c]);

/** A holding's asset class (and the user's own choice, if any) and sector, as the holdings table shows them. */
export type RowClass = {
  /** The symbol the class is stored under: an option's underlying, a future's /ROOT, else the symbol. */
  key: string;
  /** The class in effect, or null when nothing places the holding and the user must pick one. */
  label: string | null;
  needsClass: boolean;
  /** The user's own choice ("equities", "commodities:energy"), or null. */
  mine: string | null;
  inverse: boolean;
  /** What applies with no choice of the user's (a known rule, or Equities for a stock), if anything. */
  defaultLabel: string | null;
  defaultValue: string | null;
  sector: string | null;
  /** Fund sectors behind "Diversified": the largest few, as "Technology 31%". */
  sectorDetail: string | null;
};

export type SectorSources = {
  /** Single-stock sector by symbol (security_profiles). */
  stockSector: (symbol: string) => string | null | undefined;
  /** A fund's sector weights by symbol (fund_exposures, usable rows only). */
  fundSectors: (symbol: string) => Record<string, number> | undefined;
};

/** A fund this concentrated in one sector is shown as that sector; otherwise "Diversified". */
const SECTOR_FUND_SHARE = 0.6;
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function sectorFor(key: string, assetClass: string, src: SectorSources): Pick<RowClass, "sector" | "sectorDetail"> {
  // A holding still waiting for a class shows its sector too: that helps pick one.
  if (assetClass !== "equities" && assetClass !== "unclassified") return { sector: null, sectorDetail: null };
  const weights = src.fundSectors(key);
  if (weights) {
    const merged = new Map<string, number>();
    for (const [k, w] of Object.entries(weights)) merged.set(sectorName(k), (merged.get(sectorName(k)) ?? 0) + w);
    const ranked = [...merged].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
    if (ranked.length) {
      const total = ranked.reduce((s, [, w]) => s + w, 0);
      const [topName, topWeight] = ranked[0];
      if (topWeight / total >= SECTOR_FUND_SHARE) return { sector: topName, sectorDetail: null };
      return {
        sector: "Diversified",
        sectorDetail: ranked
          .slice(0, 3)
          .map(([k, w]) => `${k} ${pct(w / total)}`)
          .join(", "),
      };
    }
  }
  const stock = src.stockSector(key);
  return { sector: stock ? sectorName(stock) : null, sectorDetail: null };
}

type PositionLite = { symbol: string; kind: PositionKind; underlying_symbol: string | null };
type UserRule = { asset_class: AssetClass; sub_class: SubClass | null; direction: 1 | -1 };

/**
 * Class and sector for one position. Only a known rule, the user's choice, or a plain stock (or an
 * option on one) counts as classified: nothing is guessed from the security type here, so every
 * fund or future without a rule asks for a class.
 */
export function rowClass(
  p: PositionLite,
  lookups: { shared: ClassLookup; user: (key: string) => UserRule | undefined },
  sources: SectorSources & { isStock: (key: string) => boolean },
): RowClass {
  const key = classKeyFor(p);
  const shared = lookups.shared(key);
  const mine = lookups.user(key);
  const plainStock = p.kind === "stock" || (p.kind === "option" && sources.isStock(key));
  const fallback: UserRule | null = shared ?? (plainStock ? { asset_class: "equities", sub_class: null, direction: 1 } : null);
  const effective = mine ?? fallback;
  return {
    key,
    label: effective ? fullLabel(effective.asset_class, effective.sub_class) : null,
    needsClass: !effective,
    mine: mine ? choiceValue(mine.asset_class, mine.sub_class) : null,
    inverse: effective?.direction === -1,
    defaultLabel: fallback ? fullLabel(fallback.asset_class, fallback.sub_class) : null,
    defaultValue: fallback ? choiceValue(fallback.asset_class, fallback.sub_class) : null,
    ...sectorFor(key, effective?.asset_class ?? "unclassified", sources),
  };
}
