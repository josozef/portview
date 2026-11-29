import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { supabaseUrl } from "./env";

export const isAdminConfigured = () => Boolean(supabaseUrl && process.env.SUPABASE_SECRET_KEY);

/**
 * Service-role client: bypasses RLS. Only for the nightly cron and for
 * server code that has already checked the signed-in user owns the data.
 * Create one per request.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !key) throw new Error("SUPABASE_SECRET_KEY / NEXT_PUBLIC_SUPABASE_URL are not set.");
  return createSupabaseClient<Database>(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type AdminClient = ReturnType<typeof createAdminClient>;
