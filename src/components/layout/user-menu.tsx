import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { UserMenuClient } from "./user-menu-client";

export async function UserMenu() {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;
  return <UserMenuClient email={email} />;
}

export function UserMenuFallback() {
  return <div className="bg-muted size-8 rounded-full" aria-hidden />;
}
