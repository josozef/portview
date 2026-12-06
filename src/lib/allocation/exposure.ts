import type { PositionKind, SubClass } from "@/types/database";

import { classify, classKeyFor, type ClassLookup, type Classified } from "./classify";
import { CLASS_ORDER, type ClassKey } from "./taxonomy";

export type ExposureInput = {
  symbol: string;
  kind: PositionKind;
  description: string | null;
  underlying_symbol: string | null;
  option_type: "call" | "put" | null;
  /** Options: expiry date (YYYY-MM-DD). */
  expiration_date?: string | null;
  market_value: number | null;
  /** Signed quantity; negative means the position is held short (sold). */
  units?: number | null;
  /** Display name in place of the symbol (manual accounts). */
  label?: string;
  /** Pre-decided class (manual accounts); skips lookup. */
  classified?: Classified;
};

/** What a position is and how it is held, independent of which way it moves the portfolio. */
export type InstrumentFacts = {
  kind: PositionKind;
  /** How it is owned: "short" means sold (negative units or value), not "bets against". */
  held: "long" | "short";
  optionType: "call" | "put" | null;
  /** An option's underlying or a future's root (as /ROOT); null otherwise. */
  underlying: string | null;
  /** An inverse fund: it rises when what it tracks falls. */
  inverse: boolean;
  /** The security's own name (funds), as the broker reports it. */
  name: string | null;
  /** Options: expiry date (YYYY-MM-DD). */
  expiresOn: string | null;
};

export type ExposureItem = { symbol: string; value: number; manual?: boolean; facts?: InstrumentFacts };

export type ExposureSlice = {
  assetClass: ClassKey;
  subClass: SubClass | null;
  value: number;
  pct: number;
  /** `manual` marks a manual account, whose `symbol` is its display name. */
  items: ExposureItem[];
};

export type ExposureSummary = {
  totalValue: number;
  cash: number;
  cashPct: number;
  /** Manual accounts counted as cash (the futures account). */
  cashItems: { symbol: string; value: number }[];
  long: ExposureSlice[];
  short: ExposureSlice[];
  longPct: number;
  shortPct: number;
  netPct: number;
  grossPct: number;
  commodityLinked: number;
  commodityLinkedPct: number;
  autoClassified: string[];
  unclassifiedValue: number;
  unclassifiedPct: number;
};

/**
 * Sizing of one position: market value, flipped for inverse funds and for puts (a long put
 * bets against its underlying). The one place to change for notional sizing later.
 */
export function exposureOf(marketValue: number, direction: 1 | -1, optionType: "call" | "put" | null): number {
  return marketValue * direction * (optionType === "put" ? -1 : 1);
}

const COMMODITY_LINKED = "commodity-linked";

export function factsOf(p: ExposureInput, c: Classified): InstrumentFacts {
  const held = (p.units ?? 0) < 0 || (p.market_value ?? 0) < 0 ? "short" : "long";
  const derived = p.kind === "option" || p.kind === "future" ? classKeyFor(p) : null;
  const isFund = p.kind === "etf" || p.kind === "mutual_fund";
  return {
    kind: p.kind,
    held,
    optionType: p.kind === "option" ? p.option_type : null,
    underlying: derived,
    inverse: c.direction === -1,
    name: isFund && p.description?.trim() ? p.description.trim() : null,
    expiresOn: p.kind === "option" ? (p.expiration_date ?? null) : null,
  };
}

function sortSlices(slices: ExposureSlice[]): ExposureSlice[] {
  for (const s of slices) s.items.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return slices.sort((a, b) => CLASS_ORDER.indexOf(a.assetClass) - CLASS_ORDER.indexOf(b.assetClass) || Math.abs(b.value) - Math.abs(a.value));
}

/**
 * Positions by what they move with, as shares of total value (cash included).
 * `cash` is account cash, which already includes money-market positions, so cash-equivalent
 * positions are skipped. Inputs classified as cash (the futures account) add to it.
 */
export function buildExposure(inputs: ExposureInput[], cash: number, totalValue: number, lookup: ClassLookup): ExposureSummary {
  const share = (v: number) => (totalValue > 0 ? v / totalValue : 0);
  const long = new Map<string, ExposureSlice>();
  const short = new Map<string, ExposureSlice>();
  const auto = new Set<string>();
  let cashTotal = cash;
  const cashItems: { symbol: string; value: number }[] = [];
  let commodityLinked = 0;
  let unclassifiedValue = 0;

  for (const p of inputs) {
    if (p.kind === "cash_equivalent" && !p.classified) continue;
    const c = p.classified ?? classify(p, lookup);
    const value = exposureOf(p.market_value ?? 0, c.direction, p.option_type);
    if (value === 0) continue;
    const name = p.label ?? p.symbol;
    if (c.assetClass === "cash") {
      cashTotal += value;
      cashItems.push({ symbol: name, value });
      continue;
    }
    if (c.auto) auto.add(name);
    if (c.assetClass === "unclassified") unclassifiedValue += value;
    if (c.assetClass === "equities" && value > 0 && c.tags.includes(COMMODITY_LINKED)) commodityLinked += value;
    const side = value > 0 ? long : short;
    const key = `${c.assetClass}:${c.subClass ?? ""}`;
    const slice = side.get(key) ?? { assetClass: c.assetClass, subClass: c.subClass, value: 0, pct: 0, items: [] };
    slice.value += value;
    const same = slice.items.find((i) => i.symbol === name);
    if (same) same.value += value;
    else slice.items.push(p.label ? { symbol: name, value, manual: true } : { symbol: name, value, facts: factsOf(p, c) });
    side.set(key, slice);
  }

  const finish = (m: Map<string, ExposureSlice>) => sortSlices([...m.values()].map((s) => ({ ...s, pct: share(s.value) })));
  const longSlices = finish(long);
  const shortSlices = finish(short);
  const longSum = longSlices.reduce((t, s) => t + s.value, 0);
  const shortSum = shortSlices.reduce((t, s) => t + s.value, 0);

  return {
    totalValue,
    cash: cashTotal,
    cashPct: share(cashTotal),
    cashItems,
    long: longSlices,
    short: shortSlices,
    longPct: share(longSum),
    shortPct: share(shortSum),
    netPct: share(longSum + shortSum),
    grossPct: share(longSum - shortSum),
    commodityLinked,
    commodityLinkedPct: share(commodityLinked),
    autoClassified: [...auto],
    unclassifiedValue,
    unclassifiedPct: share(unclassifiedValue),
  };
}

/**
 * Treemap tiles: long slices plus a Cash tile when cash is positive. Negative cash (margin)
 * can't be a tile, so it is returned separately to show beside the shorts.
 */
export function treemapSlices(e: ExposureSummary): { tiles: ExposureSlice[]; negativeCash: ExposureSlice | null } {
  const cash: ExposureSlice = { assetClass: "cash", subClass: null, value: e.cash, pct: e.cashPct, items: e.cashItems };
  return { tiles: e.cash > 0 ? [...e.long, cash] : e.long, negativeCash: e.cash < 0 ? cash : null };
}
