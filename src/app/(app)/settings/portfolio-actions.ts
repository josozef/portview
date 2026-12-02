"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/app/(app)/settings/actions";
import { parsePortfolioName } from "@/lib/portfolios/portfolios";
import { createClient } from "@/lib/supabase/server";

const UNIQUE_VIOLATION = "23505";

function failure(error: { code?: string; message: string }, name?: string): ActionState {
  if (error.code === UNIQUE_VIOLATION && name) return { error: `You already have a portfolio called "${name}".` };
  return { error: error.message };
}

/** RLS scopes every query to the signed-in user; user_id defaults to auth.uid() on insert. */
export async function createPortfolio(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parsePortfolioName(String(form.get("name") ?? ""));
  if (!parsed.ok) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.from("portfolios").insert({ name: parsed.value });
  if (error) return failure(error, parsed.value);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function renamePortfolio(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parsePortfolioName(String(form.get("name") ?? ""));
  if (!parsed.ok) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.from("portfolios").update({ name: parsed.value }).eq("id", id);
  if (error) return failure(error, parsed.value);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Its accounts become unassigned (the foreign key clears their portfolio_id). */
export async function deletePortfolio(id: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.from("portfolios").delete().eq("id", id);
  if (error) return failure(error);
  revalidatePath("/", "layout");
  return { ok: true };
}
