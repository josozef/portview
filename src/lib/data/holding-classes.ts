import "server-only";

import { classKeyFor, makeLookup } from "@/lib/allocation/classify";
import { rowClass, type RowClass } from "@/lib/holdings/classes";
import type { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const CLASS_COLUMNS = "symbol, asset_class, sub_class, direction, tags";

/** Asset class and sector for each position, by position id. */
export async function loadHoldingClasses(supabase: Supabase, positions: Tables<"positions">[]): Promise<Map<string, RowClass>> {
  const keys = [...new Set(positions.map(classKeyFor))];
  if (!keys.length) return new Map();
  const [shared, user, profiles, funds] = await Promise.all([
    supabase.from("instrument_classes").select(CLASS_COLUMNS).in("symbol", keys),
    supabase.from("user_instrument_classes").select(CLASS_COLUMNS).in("symbol", keys),
    supabase.from("security_profiles").select("symbol, sector").in("symbol", keys),
    supabase.from("fund_exposures").select("symbol, usable, sector_weights").in("symbol", keys),
  ]);
  for (const r of [shared, user, profiles, funds]) if (r.error) throw new Error(r.error.message);

  const userRules = user.data ?? [];
  const userByKey = new Map(userRules.map((r) => [r.symbol.toUpperCase(), r]));
  const lookups = {
    merged: makeLookup(shared.data ?? [], userRules),
    shared: makeLookup(shared.data ?? [], []),
    user: (key: string) => userByKey.get(key),
  };
  const stockSector = new Map((profiles.data ?? []).map((p) => [p.symbol, p.sector]));
  const fundSectors = new Map((funds.data ?? []).filter((f) => f.usable).map((f) => [f.symbol, f.sector_weights]));
  const sectors = { stockSector: (s: string) => stockSector.get(s), fundSectors: (s: string) => fundSectors.get(s) };

  return new Map(positions.map((p) => [p.id, rowClass(p, lookups, sectors)]));
}
