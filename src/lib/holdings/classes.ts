import { choiceValue } from "@/lib/allocation/class-input";
import { classify, classKeyFor, type ClassLookup } from "@/lib/allocation/classify";
import { CLASS_LABEL, SUB_CLASS_LABEL, type ClassKey } from "@/lib/allocation/taxonomy";
import { sectorName } from "@/lib/lookthrough/compute";
import type { PositionKind, SubClass } from "@/types/database";

/** "Commodities · Energy", or just "Equities". */
const fullLabel = (c: ClassKey, s: SubClass | null) => (s ? `${CLASS_LABEL[c]} · ${SUB_CLASS_LABEL[s]}` : CLASS_LABEL[c]);

/** A holding's asset class (and the user's own choice, if any) and sector, as the holdings table shows them. */
export type RowClass = {
  /** The symbol the class is stored under: an option's underlying, a future's /ROOT, else the symbol. */
  key: string;
  label: string;
  /** Guessed from the security type rather than a known rule. */
  auto: boolean;
  /** The user's own choice ("equities", "commodities:energy"), or null when the built-in class applies. */
  mine: string | null;
  inverse: boolean;
  /** What applies with no choice of the user's: the shared rule or the guess from the security type. */
  defaultLabel: string;
  /** The default's form value, or null when the default is Unclassified (nothing to save an inverse flag on). */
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
  if (assetClass !== "equities") return { sector: null, sectorDetail: null };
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

type PositionLite = { symbol: string; kind: PositionKind; description: string | null; underlying_symbol: string | null };
type UserRule = { asset_class: Parameters<typeof choiceValue>[0]; sub_class: Parameters<typeof choiceValue>[1]; direction: 1 | -1 };

/** Class and sector for one position. `merged` has the user's rules over the shared ones; `shared` has the shared ones alone. */
export function rowClass(
  p: PositionLite,
  lookups: { merged: ClassLookup; shared: ClassLookup; user: (key: string) => UserRule | undefined },
  sectors: SectorSources,
): RowClass {
  const key = classKeyFor(p);
  const effective = classify(p, lookups.merged);
  const fallback = classify(p, lookups.shared);
  const mine = lookups.user(key);
  return {
    key,
    label: fullLabel(effective.assetClass, effective.subClass),
    auto: effective.auto,
    mine: mine ? choiceValue(mine.asset_class, mine.sub_class) : null,
    inverse: effective.direction === -1,
    defaultLabel: fullLabel(fallback.assetClass, fallback.subClass),
    defaultValue: fallback.assetClass === "unclassified" ? null : choiceValue(fallback.assetClass, fallback.subClass),
    ...sectorFor(key, effective.assetClass, sectors),
  };
}
