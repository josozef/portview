import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Rejects sessions whose email isn't on the allowlist (covers accounts created
 * before the "before user created" hook was enabled). Renders nothing itself.
 */
async function AllowlistGuard() {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("current_user_is_allowed");
  if (allowed === false) {
    await supabase.auth.signOut();
    redirect("/sign-in?error=invite-only");
  }
  return null;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <Suspense>
        <AllowlistGuard />
      </Suspense>
      {children}
    </AppShell>
  );
}
