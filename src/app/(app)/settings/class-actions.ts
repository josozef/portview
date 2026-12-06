"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/app/(app)/settings/actions";
import { parseClassChoice } from "@/lib/allocation/class-input";
import { createClient } from "@/lib/supabase/server";

/** Sets or clears a manual account's asset class. */
export async function saveManualAccountClass(accountId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const choice = parseClassChoice(String(form.get("asset_class") ?? ""));
  if (!choice.ok) return { error: choice.error };
  const supabase = await createClient();
  const { error } = await supabase
    .from("accounts")
    .update({ asset_class: choice.value?.asset_class ?? null, sub_class: choice.value?.sub_class ?? null })
    .eq("id", accountId)
    .eq("source", "manual");
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
