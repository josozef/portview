import { createHash } from "node:crypto";

import { THRESHOLDS } from "./config";
import type { InsightInput } from "./summary";

/**
 * Identifies "the same portfolio" for caching: which holdings, on which side, at roughly which weight
 * (rounded to a bucket), plus the knowledge version. Risk numbers and small drift don't change it.
 */
export function fingerprint(input: InsightInput, knowledgeVersion: string): string {
  const b = THRESHOLDS.fingerprintBucket;
  const parts = input.holdings
    .map((h) => `${h.side}:${h.symbol}:${Math.round(h.pct / b)}`)
    .sort()
    .join("|");
  return createHash("sha256").update(`${knowledgeVersion}\n${parts}`).digest("hex");
}
