"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/app/(app)/settings/actions";
import { parseClassChoice } from "@/lib/allocation/class-input";
import { createClient } from "@/lib/supabase/server";

const SYMBOL = /^\/?[A-Z0-9.\- ]{1,24}$/;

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
