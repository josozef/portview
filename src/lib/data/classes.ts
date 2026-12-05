import "server-only";

import { makeLookup, type ClassLookup } from "@/lib/allocation/classify";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Shared and the signed-in user's class rules for these symbols (RLS limits the user table to their rows). */
export async function loadClassLookup(supabase: Supabase, keys: string[]): Promise<ClassLookup> {
  const unique = [...new Set(keys)];
  if (!unique.length) return makeLookup([], []);
  const [shared, user] = await Promise.all([
    supabase.from("instrument_classes").select("symbol, asset_class, sub_class, direction, tags").in("symbol", unique),
    supabase.from("user_instrument_classes").select("symbol, asset_class, sub_class, direction, tags").in("symbol", unique),
  ]);
  if (shared.error) throw new Error(shared.error.message);
  if (user.error) throw new Error(user.error.message);
  return makeLookup(shared.data ?? [], user.data ?? []);
}
