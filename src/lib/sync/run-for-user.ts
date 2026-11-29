import "server-only";

import { providerForConnection } from "@/lib/connections/provider-for";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { createSupabaseSyncStore } from "./store";
import { syncConnection } from "./sync";
import type { SyncResult } from "./types";

/** The signed-in, allowlisted user's id, or throws. Every admin-client action calls this. */
export async function requireUserId(): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) throw new Error("Not signed in.");
  const { data: allowed, error } = await supabase.rpc("current_user_is_allowed");
  if (error || allowed !== true) throw new Error("This app is invite-only.");
  return sub;
}

/** Load a connection (with its encrypted key) only if it belongs to the signed-in user. */
export async function loadOwnConnection(connectionId: string) {
  const userId = await requireUserId();
  const db = createAdminClient();
  const { data, error } = await db
    .from("provider_connections")
    .select("id, user_id, client_id, consumer_key_ciphertext")
    .eq("id", connectionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Connection not found.");
  return { db, connection: data };
}

export async function syncUserConnection(connectionId: string, opts: { backfill: boolean }): Promise<SyncResult> {
  const { db, connection } = await loadOwnConnection(connectionId);
  return syncConnection({
    store: createSupabaseSyncStore(db),
    provider: providerForConnection(connection),
    connection: { id: connection.id, userId: connection.user_id },
    now: new Date(),
    backfill: opts.backfill,
  });
}
