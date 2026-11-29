import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export async function loadAccounts(supabase: Supabase): Promise<Tables<"accounts">[]> {
  const { data, error } = await supabase.from("accounts").select("*").is("archived_at", null).order("created_at");
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Latest snapshot per account (by as_of_date). */
export async function loadLatestSnapshots(supabase: Supabase, accountIds: string[]): Promise<Map<string, Tables<"account_snapshots">>> {
  const latest = new Map<string, Tables<"account_snapshots">>();
  if (!accountIds.length) return latest;
  const { data, error } = await supabase
    .from("account_snapshots")
    .select("*")
    .in("account_id", accountIds)
    .order("as_of_date", { ascending: false })
    .limit(accountIds.length * 40);
  if (error) throw new Error(error.message);
  for (const s of data ?? []) if (!latest.has(s.account_id)) latest.set(s.account_id, s);
  return latest;
}

export function includedTotal(accounts: Tables<"accounts">[], latest: Map<string, Tables<"account_snapshots">>): number {
  return accounts
    .filter((a) => a.include_in_totals)
    .reduce((sum, a) => sum + Number(latest.get(a.id)?.total_value ?? 0), 0);
}
