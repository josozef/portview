import { createHash } from "node:crypto";

import { THRESHOLDS } from "./config";
import type { InsightInput } from "./summary";

/** Weight per `exposure:symbol`, as stored with an assessment. */
export type Weights = Record<string, number>;

export function weightsOf(input: InsightInput): Weights {
  return Object.fromEntries(input.holdings.map((h) => [`${h.exposure}:${h.symbol}`, h.pct]));
}

/** Identifies the holding set (not weights) plus the knowledge version. */
export function fingerprint(input: InsightInput, knowledgeVersion: string): string {
  const parts = Object.keys(weightsOf(input)).sort().join("|");
  return createHash("sha256").update(`${knowledgeVersion}\n${parts}`).digest("hex");
}

/**
 * Whether the stored assessment no longer describes this portfolio: a holding was added or removed,
 * the knowledge changed, or any weight moved more than the threshold from the weight it was written for.
 * Comparing with the stored weights (not rounded buckets) means daily price drift never triggers it.
 */
export function needsRebuild(stored: { fingerprint: string | null; weights: Weights | null } | null, input: InsightInput, knowledgeVersion: string): boolean {
  if (!stored || !stored.weights || stored.fingerprint !== fingerprint(input, knowledgeVersion)) return true;
  const now = weightsOf(input);
  return Object.entries(now).some(([k, pct]) => Math.abs(pct - (stored.weights![k] ?? 0)) > THRESHOLDS.fingerprintBucket);
}
