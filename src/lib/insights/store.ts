import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { DAILY_REFRESH_CAP, GENERATION_TIMEOUT_MS } from "./config";
import type { Weights } from "./fingerprint";
import type { InsightContent } from "./schema";

/** The per-request server client, or the admin client after the caller has fixed `userId` from auth. */
export type InsightDb = SupabaseClient<Database>;

export type StoredInsight = {
  status: "ready" | "generating" | "failed";
  fingerprint: string | null;
  /** Holding weights the content was written for. */
  weights: Weights | null;
  knowledgeVersion: string | null;
  model: string | null;
  content: InsightContent | null;
  generatedAt: string | null;
  startedAt: string | null;
};

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export async function getInsight(db: InsightDb, userId: string, scope: string): Promise<StoredInsight | null> {
  const row = check(
    await db
      .from("portfolio_insights")
      .select("status, fingerprint, weights, knowledge_version, model, content, generated_at, started_at")
      .eq("user_id", userId)
      .eq("scope", scope)
      .maybeSingle(),
  );
  if (!row) return null;
  return {
    status: row.status,
    fingerprint: row.fingerprint,
    weights: (row.weights as Weights | null) ?? null,
    knowledgeVersion: row.knowledge_version,
    model: row.model,
    // Reads written before `tactical` existed lack it.
    content: row.content ? { ...(row.content as InsightContent), tactical: (row.content as Partial<InsightContent>).tactical ?? [] } : null,
    generatedAt: row.generated_at,
    startedAt: row.started_at,
  };
}

/**
 * Marks the row as generating, atomically: true for exactly one caller. A run still marked generating
 * after GENERATION_TIMEOUT_MS is treated as dead and may be claimed again.
 */
export async function claimGeneration(db: InsightDb, userId: string, scope: string, now: Date): Promise<boolean> {
  const startedAt = now.toISOString();
  const inserted = check(
    await db
      .from("portfolio_insights")
      .upsert({ user_id: userId, scope, status: "generating", started_at: startedAt }, { onConflict: "user_id,scope", ignoreDuplicates: true })
      .select("user_id"),
  );
  if (inserted && inserted.length) return true;
  const cutoff = new Date(now.getTime() - GENERATION_TIMEOUT_MS).toISOString();
  const updated = check(
    await db
      .from("portfolio_insights")
      .update({ status: "generating", started_at: startedAt })
      .eq("user_id", userId)
      .eq("scope", scope)
      .or(`status.neq.generating,started_at.lt."${cutoff}"`)
      .select("user_id"),
  );
  return Boolean(updated && updated.length);
}

export async function saveInsight(
  db: InsightDb,
  userId: string,
  scope: string,
  row: { fingerprint: string; weights: Weights; knowledgeVersion: string; model: string; content: InsightContent },
): Promise<void> {
  check(
    await db
      .from("portfolio_insights")
      .update({
        status: "ready",
        fingerprint: row.fingerprint,
        weights: row.weights,
        knowledge_version: row.knowledgeVersion,
        model: row.model,
        content: row.content,
        generated_at: new Date().toISOString(),
        error: null,
      })
      .eq("user_id", userId)
      .eq("scope", scope),
  );
}

/** Records a failed run; the previous content stays so the card can keep showing it. */
export async function failInsight(db: InsightDb, userId: string, scope: string, error: string): Promise<void> {
  check(await db.from("portfolio_insights").update({ status: "failed", error: error.slice(0, 500) }).eq("user_id", userId).eq("scope", scope));
}

export function nextRefresh(
  row: { refresh_day: string | null; refresh_count: number },
  today: string,
): { allowed: boolean; refresh_day: string; refresh_count: number } {
  const count = row.refresh_day === today ? row.refresh_count : 0;
  if (count >= DAILY_REFRESH_CAP) return { allowed: false, refresh_day: today, refresh_count: count };
  return { allowed: true, refresh_day: today, refresh_count: count + 1 };
}

/**
 * Uses one of today's manual refreshes; false at the cap. Each write is conditional, so two concurrent
 * calls can't both take the last one. Call with the admin client: users can only read this table.
 */
export async function takeRefresh(db: InsightDb, userId: string, scope: string, today: string): Promise<boolean> {
  const rows = (r: { data: unknown }) => Array.isArray(r.data) && r.data.length > 0;
  // First refresh ever for this scope: create the row already counted.
  const inserted = await db
    .from("portfolio_insights")
    .upsert({ user_id: userId, scope, status: "ready", refresh_day: today, refresh_count: 1 }, { onConflict: "user_id,scope", ignoreDuplicates: true })
    .select("user_id");
  check(inserted);
  if (rows(inserted)) return true;
  // First refresh today.
  const newDay = await db
    .from("portfolio_insights")
    .update({ refresh_day: today, refresh_count: 1 })
    .eq("user_id", userId)
    .eq("scope", scope)
    .or(`refresh_day.is.null,refresh_day.neq.${today}`)
    .select("user_id");
  check(newDay);
  if (rows(newDay)) return true;
  // Another refresh today: increment if still under the cap and unchanged since we read it.
  const row = check(await db.from("portfolio_insights").select("refresh_count").eq("user_id", userId).eq("scope", scope).maybeSingle());
  const count = row?.refresh_count ?? DAILY_REFRESH_CAP;
  if (!nextRefresh({ refresh_day: today, refresh_count: count }, today).allowed) return false;
  const bumped = await db
    .from("portfolio_insights")
    .update({ refresh_count: count + 1 })
    .eq("user_id", userId)
    .eq("scope", scope)
    .eq("refresh_day", today)
    .eq("refresh_count", count)
    .select("user_id");
  check(bumped);
  return rows(bumped);
}

export async function insightsEnabled(db: InsightDb, userId: string): Promise<boolean> {
  const row = check(await db.from("user_preferences").select("ai_insights_enabled").eq("user_id", userId).maybeSingle());
  return row?.ai_insights_enabled ?? true;
}

export async function setInsightsEnabled(db: InsightDb, userId: string, on: boolean): Promise<void> {
  check(await db.from("user_preferences").upsert({ user_id: userId, ai_insights_enabled: on }, { onConflict: "user_id" }));
}
