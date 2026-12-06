import type { GuardrailGap } from "./guardrails";

export type InsightContent = {
  /** One sentence naming the portfolio's character. */
  headline: string;
  /** The worldview the holdings express, compared with MPT and the conventional approach. */
  philosophy: string;
  /** Near-term (1-3 month) tilts within the longer-term (2-5 year) strategy, from recent moves; may be empty. */
  tactical: string[];
  /** How the portfolio compares with benchmarks, averages and top performers. */
  scorecard: string[];
  /** One item per supplied gap. */
  guardrails: { gapId: string; title: string; detail: string }[];
  /** A note per asset class. */
  allocation: { classKey: string; note: string }[];
  riskNote: string;
  allocationNote: string;
};

const str = { type: "string" } as const;
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

/** JSON schema for `output_config.format`. */
export const INSIGHT_SCHEMA = obj({
  headline: str,
  philosophy: str,
  tactical: { type: "array", items: str },
  scorecard: { type: "array", items: str },
  guardrails: { type: "array", items: obj({ gapId: str, title: str, detail: str }) },
  allocation: { type: "array", items: obj({ classKey: str, note: str }) },
  riskNote: str,
  allocationNote: str,
});

const isStr = (v: unknown): v is string => typeof v === "string";
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The model's answer, checked; null when its shape is wrong or it explains a gap we did not supply. */
export function parseInsightContent(raw: unknown, gaps: GuardrailGap[]): InsightContent | null {
  if (!isObj(raw)) return null;
  const { headline, philosophy, scorecard, guardrails, allocation, riskNote, allocationNote } = raw;
  if (!isStr(headline) || !isStr(philosophy) || !isStr(riskNote) || !isStr(allocationNote)) return null;
  if (!Array.isArray(scorecard) || !scorecard.every(isStr)) return null;
  // Reads written before tactical existed have none.
  const tactical = raw.tactical === undefined ? [] : raw.tactical;
  if (!Array.isArray(tactical) || !tactical.every(isStr)) return null;
  if (!Array.isArray(guardrails) || !guardrails.every((g) => isObj(g) && isStr(g.gapId) && isStr(g.title) && isStr(g.detail))) return null;
  if (!Array.isArray(allocation) || !allocation.every((a) => isObj(a) && isStr(a.classKey) && isStr(a.note))) return null;
  const known = new Set(gaps.map((g) => g.id));
  const items = guardrails as InsightContent["guardrails"];
  if (!items.every((g) => known.has(g.gapId))) return null;
  return {
    headline,
    philosophy,
    tactical,
    scorecard,
    guardrails: items.map(({ gapId, title, detail }) => ({ gapId, title, detail })),
    allocation: (allocation as InsightContent["allocation"]).map(({ classKey, note }) => ({ classKey, note })),
    riskNote,
    allocationNote,
  };
}
