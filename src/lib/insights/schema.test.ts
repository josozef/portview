import { describe, expect, it } from "vitest";

import type { GuardrailGap } from "./guardrails";
import { parseInsightContent } from "./schema";

const gaps: GuardrailGap[] = [{ id: "holding:NVDA", kind: "holding", key: "NVDA", pct: 0.12, reference: 0.1, severity: "warn", direction: "over" }];
const valid = {
  headline: "A bet on inflation.",
  philosophy: "Reads like a bet on inflation.",
  scorecard: ["Sharpe 0.8 vs SPY 0.8."],
  guardrails: [{ gapId: "holding:NVDA", title: "NVDA is 12%", detail: "Above the 10% rule of thumb." }],
  allocation: [{ classKey: "equities", note: "Mostly US large cap." }],
  riskNote: "Risk is in line with SPY.",
  allocationNote: "Heavy in equities.",
};

describe("parseInsightContent", () => {
  it("accepts a valid response", () => {
    expect(parseInsightContent(valid, gaps)).toEqual(valid);
  });
  it("rejects a missing field", () => {
    const rest: Partial<typeof valid> = { ...valid };
    delete rest.riskNote;
    expect(parseInsightContent(rest, gaps)).toBeNull();
  });
  it("rejects a guardrail for a gap that was not supplied", () => {
    expect(parseInsightContent({ ...valid, guardrails: [{ gapId: "class:bonds", title: "x", detail: "y" }] }, gaps)).toBeNull();
  });
});
