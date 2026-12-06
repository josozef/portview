import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { INSIGHTS_MODEL } from "./config";
import { ungroundedNumbers } from "./grounding";
import { type Knowledge, loadKnowledge } from "./knowledge";
import { systemPrompt, userMessage } from "./prompt";
import { INSIGHT_SCHEMA, type InsightContent, parseInsightContent } from "./schema";
import type { InsightInput } from "./summary";

export type InsightClient = Pick<Anthropic, "beta">;

/**
 * Two attempts, each at most two 60 s requests (one SDK retry), fit inside the dashboard route's 300 s maxDuration,
 * so a slow or failing run reaches failInsight instead of being killed mid-flight.
 */
export const clientOptions = { timeout: 60_000, maxRetries: 1 };
export type GenerateResult = { ok: true; content: InsightContent; model: string } | { ok: false; error: string };

type Attempt = { ok: true; content: InsightContent; model: string } | { ok: false; problem: string };

async function attempt(client: InsightClient, system: string, messages: Anthropic.Beta.BetaMessageParam[], input: InsightInput, sources: string[]): Promise<Attempt> {
  const res = await client.beta.messages.create({
    model: INSIGHTS_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: INSIGHT_SCHEMA } },
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages,
  });
  if (res.stop_reason === "refusal") return { ok: false, problem: "The model declined to answer." };
  if (res.stop_reason === "max_tokens") return { ok: false, problem: "The answer was cut off; keep it shorter." };
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, problem: "The answer was not valid JSON." };
  }
  const content = parseInsightContent(raw, input.gaps);
  if (!content) return { ok: false, problem: "The answer did not match the schema, or explained a gap that was not supplied." };
  const loose = ungroundedNumbers(content, sources);
  if (loose.length) {
    return { ok: false, problem: `These numbers appear in neither the summary nor the reference material: ${loose.join(", ")}. Remove them or use supported figures.` };
  }
  return { ok: true, content, model: res.model };
}

/** One assessment: one request, and one retry that names what was wrong with the first answer. */
export async function generateInsight(input: InsightInput, deps: { client?: InsightClient; knowledge?: Knowledge } = {}): Promise<GenerateResult> {
  const knowledge = deps.knowledge ?? (await loadKnowledge());
  const client = deps.client ?? new Anthropic(clientOptions);
  const system = systemPrompt(knowledge.text);
  const user = userMessage(input);
  const sources = [user, knowledge.text];
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: user }];

  try {
    const first = await attempt(client, system, messages, input, sources);
    if (first.ok) return first;
    const second = await attempt(client, system, [...messages, { role: "user", content: `Your previous answer could not be used. ${first.problem} Answer again in full.` }], input, sources);
    if (second.ok) return second;
    return { ok: false, error: second.problem };
  } catch (e) {
    if (e instanceof Anthropic.APIError) return { ok: false, error: `Anthropic API error ${e.status ?? ""}: ${e.message}` };
    throw e;
  }
}
