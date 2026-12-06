"use server";

import { revalidatePath } from "next/cache";

import { setInsightsEnabled } from "@/lib/insights/store";
import { createClient } from "@/lib/supabase/server";
import { requireUserId } from "@/lib/sync/run-for-user";

/** Turns the AI portfolio read on or off for the signed-in user. */
export async function setAiInsights(on: boolean): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    await setInsightsEnabled(await createClient(), userId, on);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
