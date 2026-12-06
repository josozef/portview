import { buildInsightInput } from "@/lib/insights/summary";
import type { InsightView } from "@/lib/insights/refresh";

import { demoExposure, demoLookThrough, demoPerformance } from "./data";

const gaps = buildInsightInput({ exposure: demoExposure, lookThrough: demoLookThrough, perf: demoPerformance }).gaps;

/** Made-up AI read for the demo screens (never real data or a real model answer). */
export const demoInsight: InsightView = {
  state: "ready",
  stale: false,
  generatedAt: "2026-12-01T14:00:00Z",
  model: "claude-opus-5-5",
  gaps,
  content: {
    headline: "A growth-first index portfolio with a tech tilt and a small hedge against inflation.",
    philosophy:
      "This reads like someone who expects steady growth led by technology, but doesn't fully trust paper money: broad stock funds form the core, a few large tech names sit on top, and gold and bitcoin act as insurance against inflation. Compared with a conventional, market-weighted portfolio, it holds far more stocks and very few bonds, so it leans on growth rather than balance.",
    tactical: ["Added to gold after a strong month for stocks, a modest hedge on top of the growth core."],
    scorecard: ["Moves almost exactly with the S&P 500.", "Better risk-adjusted return than a typical 60/40 mix.", "Below what the top endowments achieve, which use private assets."],
    guardrails: gaps.map((g) => ({ gapId: g.id, title: `${g.key} ${g.direction === "under" ? "underweight" : "overweight"}`, detail: "Well away from a market-weighted mix; worth knowing, not necessarily wrong." })),
    allocation: [
      { classKey: "equities", note: "The core, mostly broad US funds with a large-cap technology tilt." },
      { classKey: "commodities", note: "Gold as an inflation and crisis hedge." },
    ],
    riskNote: "Risk sits close to the S&P 500.",
    allocationNote: "Stocks dominate; bonds are a small slice.",
  },
};
