import { describe, expect, it } from "vitest";

import { systemPrompt } from "./prompt";

describe("systemPrompt", () => {
  it("Final#5: says sector, region and style weights are shares of equities", () => {
    expect(systemPrompt("k")).toMatch(/sectors, regions and style are shares of the equity holdings/i);
  });
  it("RF2: says what null risk stats mean", () => {
    expect(systemPrompt("k")).toMatch(/stats.*null/i);
  });
});

describe("brevity", () => {
  it("asks for a headline, short fields and sparing numbers", () => {
    const p = systemPrompt("k");
    expect(p).toMatch(/headline: one sentence, at most 20 words/);
    expect(p).toMatch(/60 to 100 words/);
    expect(p).toMatch(/at most one number per field/);
  });
  it("treats gainsIf as authoritative and premium only for sold options", () => {
    const p = systemPrompt("K");
    expect(p).toContain('never infer direction from "exposure" alone');
    expect(p).toContain("never as a short position");
    expect(p).toContain('Only holdings with held "short" on an option collect premium');
  });
  it("asks for tactical tilts from recent moves and short-dated options", () => {
    const p = systemPrompt("K");
    expect(p).toContain("3. tactical:");
    expect(p).toContain("recentMoves");
    expect(p).toContain("Return an empty list when there are no recent moves");
  });
});
