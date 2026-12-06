import { describe, expect, it } from "vitest";

import { ungroundedNumbers } from "./grounding";
import type { InsightContent } from "./schema";

const content = (text: string): InsightContent => ({
  headline: "",
  philosophy: text,
  tactical: [],
  scorecard: [],
  guardrails: [],
  allocation: [],
  riskNote: "",
  allocationNote: "",
});

describe("ungroundedNumbers", () => {
  it("accepts a figure quoted from the knowledge", () => {
    expect(ungroundedNumbers(content("World 60/40 ran a Sharpe of 0.45 [S2]."), ["Sharpe 0.45"])).toEqual([]);
  });
  it("accepts a fraction from the summary shown as a percent", () => {
    expect(ungroundedNumbers(content("GLD is 12% of the portfolio, 12.0% exactly."), ['{"pct":0.1204}'])).toEqual([]);
  });
  it("flags a figure from nowhere", () => {
    expect(ungroundedNumbers(content("Top funds average a 1.2 Sharpe."), ["Sharpe 0.45"])).toEqual(["1.2"]);
  });
  it("ignores years and small counts", () => {
    expect(ungroundedNumbers(content("Since 1965, 3 managers stand out."), [""])).toEqual([]);
  });
  it("checks the tactical bullets too", () => {
    expect(ungroundedNumbers({ ...content(""), tactical: ["Added energy after a 4.7% drop."] }, [""])).toEqual(["4.7%"]);
  });
});
