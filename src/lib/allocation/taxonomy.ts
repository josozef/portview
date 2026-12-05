import type { AssetClass, SubClass } from "@/types/database";

/** An asset class, or "unclassified" for positions nothing could place. */
export type ClassKey = AssetClass | "unclassified";

export const CLASS_ORDER: ClassKey[] = ["equities", "bonds", "commodities", "currencies", "other", "unclassified", "cash"];

export const CLASS_LABEL: Record<ClassKey, string> = {
  equities: "Equities",
  bonds: "Bonds",
  commodities: "Commodities",
  currencies: "Currencies",
  cash: "Cash",
  other: "Other",
  unclassified: "Unclassified",
};

export const SUB_CLASS_LABEL: Record<SubClass, string> = {
  precious_metals: "Precious metals",
  industrial_metals: "Industrial metals",
  energy: "Energy",
  softs_agriculture: "Softs & agriculture",
  broad_commodities: "Broad commodities",
  fiat: "Fiat",
  crypto: "Crypto",
};

export const SUB_CLASSES: Record<"commodities" | "currencies", SubClass[]> = {
  commodities: ["precious_metals", "industrial_metals", "energy", "softs_agriculture", "broad_commodities"],
  currencies: ["fiat", "crypto"],
};

export const ASSET_CLASSES: AssetClass[] = ["equities", "bonds", "commodities", "currencies", "cash", "other"];

/** "Commodities · Energy", or just the class label. */
export function classLabel(assetClass: ClassKey, subClass: SubClass | null): string {
  return subClass ? SUB_CLASS_LABEL[subClass] : CLASS_LABEL[assetClass];
}
