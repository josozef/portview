import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export async function loadAccounts(supabase: Supabase): Promise<Tables<"accounts">[]> {
  const { data, error } = await supabase.from("accounts").select("*").is("archived_at", null).order("created_at");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function loadPortfolios(supabase: Supabase): Promise<Tables<"portfolios">[]> {
  const { data, error } = await supabase.from("portfolios").select("*").order("name");
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Latest snapshot per account (by as_of_date). One small query per account, so a
 * rarely updated account (manual, disconnected) is never crowded out by busier ones. */
export async function loadLatestSnapshots(supabase: Supabase, accountIds: string[]): Promise<Map<string, Tables<"account_snapshots">>> {
  const latest = new Map<string, Tables<"account_snapshots">>();
  const results = await Promise.all(
    accountIds.map((id) => supabase.from("account_snapshots").select("*").eq("account_id", id).order("as_of_date", { ascending: false }).limit(1)),
  );
  for (const { data, error } of results) {
    if (error) throw new Error(error.message);
    const row = data?.[0];
    if (row) latest.set(row.account_id, row);
  }
  return latest;
}

export function includedTotal(accounts: Tables<"accounts">[], latest: Map<string, Tables<"account_snapshots">>): number {
  return accounts
    .filter((a) => a.include_in_totals)
    .reduce((sum, a) => sum + Number(latest.get(a.id)?.total_value ?? 0), 0);
}
