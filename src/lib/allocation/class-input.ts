import type { Parsed } from "@/lib/manual/inputs";
import type { AssetClass, SubClass } from "@/types/database";

import { ASSET_CLASSES, CLASS_LABEL, SUB_CLASS_LABEL, SUB_CLASSES } from "./taxonomy";

export type ClassChoice = { asset_class: AssetClass; sub_class: SubClass | null };

/** Form value for a class: "equities", "commodities:energy". */
export function choiceValue(assetClass: AssetClass, subClass: SubClass | null): string {
  return subClass ? `${assetClass}:${subClass}` : assetClass;
}

/** Every selectable class; classes with sub-classes are offered only by sub-class. */
export const CLASS_CHOICES: { value: string; label: string }[] = ASSET_CLASSES.flatMap((c) =>
  c === "commodities" || c === "currencies"
    ? SUB_CLASSES[c].map((s) => ({ value: choiceValue(c, s), label: `${CLASS_LABEL[c]} · ${SUB_CLASS_LABEL[s]}` }))
    : [{ value: c, label: CLASS_LABEL[c] }],
);

const VALID = new Set(CLASS_CHOICES.map((c) => c.value));

/** "" clears the choice (null). */
export function parseClassChoice(raw: string): Parsed<ClassChoice | null> {
  const value = raw.trim();
  if (!value) return { ok: true, value: null };
  if (!VALID.has(value)) return { ok: false, error: "Choose an asset class." };
  const [asset_class, sub_class] = value.split(":") as [AssetClass, SubClass | undefined];
  return { ok: true, value: { asset_class, sub_class: sub_class ?? null } };
}
