import { NextResponse, type NextRequest } from "next/server";

import { providerForConnection, type StoredConnection } from "@/lib/connections/provider-for";
import { fetchMarketData } from "@/lib/market/fetch";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseSyncStore } from "@/lib/sync/store";
import { syncAll } from "@/lib/sync/sync";

export const maxDuration = 300;

/** Nightly job (vercel.json cron): sync every active connection, then market data. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !isAdminConfigured() || !process.env.PORTSNIPER_ENCRYPTION_KEY) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();
  const { data: connections, error } = await db
    .from("provider_connections")
    .select("id, user_id, client_id, consumer_key_ciphertext")
    .neq("status", "disabled");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const byId = new Map((connections ?? []).map((c) => [c.id, c as StoredConnection]));
  const now = new Date();
  const results = await syncAll({
    store: createSupabaseSyncStore(db),
    connections: (connections ?? []).map((c) => ({ id: c.id, userId: c.user_id })),
    providerFor: (c) => providerForConnection(byId.get(c.id)!),
    now,
  });

  let marketError: string | null = null;
  try {
    await fetchMarketData(db, now);
  } catch (e) {
    marketError = e instanceof Error ? e.message : String(e);
  }

  return NextResponse.json({
    synced: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    marketError,
  });
}
