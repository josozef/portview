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
    philosophy:
      "This reads like a growth-first index investor with a technology tilt and a modest hedge against currency debasement. Broad US and international funds form the core, a few mega-cap technology names sit on top, and gold plus a bitcoin fund act as insurance against inflation and monetary excess.\n\nCompared with the market portfolio, it holds far more equity and far less in bonds, so it leans on growth rather than balance. A conventional advisor would start from a stock and bond split and add commodities sparingly; this portfolio starts from equities and adds diversifiers at the edges.",
    scorecard: [
      "Return and volatility track SPY closely over the period, with a similar Sharpe ratio.",
      "Long-run 60/40 portfolios have delivered Sharpe ratios of about 0.25 to 0.45 [S2].",
      "Top endowments reached a Sharpe of 0.56 over ten years with heavy alternatives [H4].",
    ],
    guardrails: gaps.map((g) => ({ gapId: g.id, title: `${g.key} ${g.direction === "under" ? "underweight" : "overweight"}`, detail: "Well away from the reference weight; worth knowing, not necessarily wrong." })),
    allocation: [
      { classKey: "equities", note: "The core, mostly broad US funds with a large-cap technology tilt." },
      { classKey: "commodities", note: "Gold as an inflation and crisis hedge." },
    ],
    riskNote: "Risk sits close to the S&P 500: similar volatility and drawdown, with beta near 1.",
    allocationNote: "Equities dominate and bonds are a small slice, well below the market portfolio's weight.",
  },
};
