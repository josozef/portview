"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/app/(app)/settings/actions";
import { parseClassChoice } from "@/lib/allocation/class-input";
import { createClient } from "@/lib/supabase/server";

const SYMBOL = /^\/?[A-Z0-9.\- ]{1,24}$/;

/** Sets or clears the signed-in user's class for a symbol (the Settings form). */
export async function saveSymbolClass(symbolRaw: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return setSymbolClass(symbolRaw, String(form.get("asset_class") ?? ""), form.get("inverse") === "on");
}

/**
 * Sets the signed-in user's class for a symbol ("equities", "commodities:energy"), or clears it
 * with "". RLS scopes rows to the user. Used by the holdings table's class picker.
 */
export async function setSymbolClass(symbolRaw: string, value: string, inverse: boolean): Promise<ActionState> {
  const symbol = symbolRaw.trim().toUpperCase();
  if (!SYMBOL.test(symbol)) return { error: "That symbol isn't valid." };
  const choice = parseClassChoice(value);
  if (!choice.ok) return { error: choice.error };
  const supabase = await createClient();
  const { error } = choice.value
    ? await supabase
        .from("user_instrument_classes")
        .upsert({ symbol, ...choice.value, direction: inverse ? -1 : 1 }, { onConflict: "user_id,symbol" })
    : await supabase.from("user_instrument_classes").delete().eq("symbol", symbol);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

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
