import "server-only";

import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Flows the user still needs to look at (RLS scopes this to the signed-in user). */
export async function countFlowsNeedingReview(supabase: Supabase): Promise<number> {
  const { count, error } = await supabase.from("cash_flows").select("id", { count: "exact", head: true }).eq("status", "needs_review");
  if (error) throw new Error(error.message);
  return count ?? 0;
}
