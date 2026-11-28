import { Database } from "lucide-react";

import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Shown until Supabase env vars are set, so the app is honest about sample data. */
export function SetupNotice() {
  if (isSupabaseConfigured) return null;

  return (
    <div className="bg-muted/50 text-muted-foreground mb-6 flex items-start gap-3 rounded-lg border p-4 text-sm">
      <Database className="mt-0.5 size-4 shrink-0" />
      <p>
        Showing sample data. Connect a database by setting{" "}
        <code className="text-foreground font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="text-foreground font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>{" "}
        (see <code className="text-foreground font-mono">.env.example</code>).
      </p>
    </div>
  );
}
