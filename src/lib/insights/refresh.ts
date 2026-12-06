import "server-only";

import { after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

import { GENERATION_TIMEOUT_MS, isInsightsConfigured } from "./config";
import { fingerprint, needsRebuild, weightsOf } from "./fingerprint";
import { generateInsight } from "./generate";
import type { GuardrailGap } from "./guardrails";
import { loadKnowledge } from "./knowledge";
import { PROMPT_VERSION } from "./prompt";
import type { InsightContent } from "./schema";
import * as store from "./store";
import type { InsightDb } from "./store";
import type { InsightInput } from "./summary";

/** After a failed run, wait this long before a dashboard visit tries again on its own. */
const FAILURE_BACKOFF_MS = 6 * 60 * 60_000;

export type InsightView = {
  state: "off" | "empty" | "pending" | "ready" | "failed";
  content: InsightContent | null;
  generatedAt: string | null;
  model: string | null;
  gaps: GuardrailGap[];
  stale: boolean;
};

export type RefreshDeps = {
  configured: () => boolean;
  enabled: (db: InsightDb, userId: string) => Promise<boolean>;
  knowledge: () => Promise<{ text: string; version: string }>;
  now: () => Date;
  /** Runs work after the response is sent. */
  schedule: (fn: () => Promise<void>) => void;
  /** Client for background writes. Callers pass only a `userId` taken from auth. */
  backgroundDb: () => InsightDb;
  getInsight: typeof store.getInsight;
  claimGeneration: typeof store.claimGeneration;
  saveInsight: typeof store.saveInsight;
  failInsight: typeof store.failInsight;
  generate: typeof generateInsight;
};

export const defaultDeps: RefreshDeps = {
  configured: isInsightsConfigured,
  enabled: store.insightsEnabled,
  // The prompt version rides on the knowledge version, so changing either rewrites stored reads.
  knowledge: async () => {
    const k = await loadKnowledge();
    return { ...k, version: `${k.version}+prompt${PROMPT_VERSION}` };
  },
  now: () => new Date(),
  schedule: (fn) =>
    after(() =>
      fn().catch((e) => {
        console.error("[insights] background generation failed", e);
      }),
    ),
  // The request's cookie-bound client is not reliable after the response; the service role is,
  // and every write is scoped to the authenticated user id the page resolved.
  backgroundDb: () => createAdminClient() as unknown as InsightDb,
  getInsight: store.getInsight,
  claimGeneration: store.claimGeneration,
  saveInsight: store.saveInsight,
  failInsight: store.failInsight,
  generate: generateInsight,
};

/** Claims the scope, generates, and stores the result (or the failure). */
export async function runGeneration(userId: string, scope: string, input: InsightInput, deps: RefreshDeps = defaultDeps): Promise<void> {
  const db = deps.backgroundDb();
  if (!(await deps.claimGeneration(db, userId, scope, deps.now()))) return;
  try {
    const knowledge = await deps.knowledge();
    const res = await deps.generate(input, { knowledge });
    if (res.ok) {
      await deps.saveInsight(db, userId, scope, {
        fingerprint: fingerprint(input, knowledge.version),
        weights: weightsOf(input),
        knowledgeVersion: knowledge.version,
        model: res.model,
        content: res.content,
      });
    } else {
      await deps.failInsight(db, userId, scope, res.error);
    }
  } catch (e) {
    await deps.failInsight(db, userId, scope, e instanceof Error ? e.message : String(e));
  }
}

/**
 * The stored assessment for this user and scope ('all' or a portfolio id). When the portfolio or the
 * knowledge has changed, it returns the old one and rebuilds in the background.
 */
export async function loadInsight(db: InsightDb, userId: string, scope: string, input: InsightInput, deps: RefreshDeps = defaultDeps): Promise<InsightView> {
  const view = (state: InsightView["state"], row: store.StoredInsight | null = null, stale = false): InsightView => ({
    state,
    content: row?.content ?? null,
    generatedAt: row?.generatedAt ?? null,
    model: row?.model ?? null,
    gaps: input.gaps,
    stale,
  });
  if (!deps.configured() || !(await deps.enabled(db, userId))) return view("off");
  if (input.holdings.length === 0) return view("empty");

  const [row, knowledge] = await Promise.all([deps.getInsight(db, userId, scope), deps.knowledge()]);
  const stale = needsRebuild(row, input, knowledge.version);
  const since = (iso: string | null) => (iso ? deps.now().getTime() - new Date(iso).getTime() : Infinity);
  const running = row?.status === "generating" && since(row.startedAt) < GENERATION_TIMEOUT_MS;
  // A run still marked generating past the timeout was killed by the platform: back off as for a failure.
  const backingOff = (row?.status === "failed" || (row?.status === "generating" && !running)) && since(row.startedAt) < FAILURE_BACKOFF_MS;

  if (stale && !running && !backingOff) deps.schedule(() => runGeneration(userId, scope, input, deps));

  if (row?.content) return view(row.status === "failed" ? "failed" : "ready", row, stale);
  return view(row?.status === "failed" && backingOff ? "failed" : "pending", row, stale);
}
