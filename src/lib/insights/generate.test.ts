import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { exposure, lookThrough, perf, TOTAL } from "./fixtures";
import { generateInsight, type InsightClient } from "./generate";
import { userMessage } from "./prompt";
import { buildInsightInput } from "./summary";

const input = buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: perf() });
const knowledge = { text: "World 60/40 Sharpe 0.45 [S2].", version: "v1" };
const ok = (philosophy: string) => ({
  stop_reason: "end_turn",
  model: "claude-opus-5-5",
  content: [
    {
      type: "text",
      text: JSON.stringify({
        headline: "A growth-heavy portfolio.",
        philosophy,
        tactical: [],
  scorecard: ["Sharpe 0.8, in line with SPY."],
        guardrails: input.gaps.map((g) => ({ gapId: g.id, title: g.key, detail: "Above its reference." })),
        allocation: [],
        riskNote: "In line with SPY.",
        allocationNote: "Mostly equities.",
      }),
    },
  ],
});
const refusal = { stop_reason: "refusal", model: "claude-opus-5-5", content: [] };

function client(responses: unknown[]) {
  const create = vi.fn();
  for (const r of responses) create.mockResolvedValueOnce(r);
  return { client: { beta: { messages: { create } } } as unknown as InsightClient, create };
}

describe("generateInsight", () => {
  it("returns parsed content", async () => {
    const { client: c, create } = client([ok("Reads like a bet on inflation, Sharpe 0.45 like 60/40.")]);
    const res = await generateInsight(input, { client: c, knowledge });
    expect(res.ok).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    const req = create.mock.calls[0][0];
    expect(req.model).toBe("claude-opus-5-5");
    expect(req.output_config).toMatchObject({ effort: "medium", format: { type: "json_schema" } });
    expect(req.fallbacks).toBe("default");
  });

  it("RF4: retries once when a number is not in the sources", async () => {
    const { client: c, create } = client([ok("Top funds average a 1.2 Sharpe."), ok("Reads like a bet on inflation.")]);
    const res = await generateInsight(input, { client: c, knowledge });
    expect(res.ok).toBe(true);
    expect(create).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("1.2");
  });

  it("RF4: gives up after two refusals", async () => {
    const { client: c } = client([refusal, refusal]);
    expect((await generateInsight(input, { client: c, knowledge })).ok).toBe(false);
  });

  it("sends no dollar amounts", () => {
    expect(userMessage(input)).not.toContain(String(TOTAL));
  });
});

describe("client limits", () => {
  it("Final#4: bounds each request so a failure is recorded before the route times out", async () => {
    const { clientOptions } = await import("./generate");
    expect(clientOptions).toEqual({ timeout: 60_000, maxRetries: 1 });
  });
});
