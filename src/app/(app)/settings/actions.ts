"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { providerForConnection } from "@/lib/connections/provider-for";
import { encryptSecret, getEncryptionKey } from "@/lib/crypto/secrets";
import { parsePortfolioId } from "@/lib/portfolios/portfolios";
import { createSnapTradeProvider } from "@/lib/providers/snaptrade/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadOwnConnection, requireUserId, syncUserConnection } from "@/lib/sync/run-for-user";

export type ActionState = { error?: string; ok?: boolean; message?: string } | null;

export async function saveSnapTradeKey(_prev: ActionState, form: FormData): Promise<ActionState> {
  const clientId = String(form.get("clientId") ?? "").trim();
  const consumerKey = String(form.get("consumerKey") ?? "").trim();
  if (!clientId || !consumerKey) return { error: "Enter both the Client ID and the Consumer Key." };

  const userId = await requireUserId();
  try {
    await createSnapTradeProvider({ clientId, consumerKey }).check();
  } catch {
    return { error: "SnapTrade rejected these keys. Check them in the SnapTrade dashboard and try again." };
  }

  const db = createAdminClient();
  const { error } = await db.from("provider_connections").upsert(
    {
      user_id: userId,
      provider: "snaptrade",
      client_id: clientId,
      consumer_key_ciphertext: encryptSecret(consumerKey, getEncryptionKey()),
      key_type: "personal",
      status: "active",
      last_error: null,
    },
    { onConflict: "user_id,provider" },
  );
  if (error) return { error: error.message };
  revalidatePath("/settings");
  return { ok: true };
}

async function origin() {
  const h = await headers();
  return h.get("origin") ?? `https://${h.get("host")}`;
}

export async function linkBrokerage(connectionId: string, reconnect: boolean): Promise<void> {
  const { connection } = await loadOwnConnection(connectionId);
  const provider = providerForConnection(connection);
  const reconnectConnectionId = reconnect ? (await provider.listDisabledConnectionIds())[0] : undefined;
  const url = await provider.getConnectUrl({ returnUrl: `${await origin()}/settings/linked?c=${connectionId}`, reconnectConnectionId });
  redirect(url);
}

export async function syncNow(connectionId: string): Promise<void> {
  const result = await syncUserConnection(connectionId, { backfill: false });
  revalidatePath("/", "layout");
  redirect(result.ok ? "/settings?synced=1" : `/settings?error=${encodeURIComponent(result.error ?? "Sync failed")}`);
}

export async function disconnect(connectionId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("provider_connections").delete().eq("id", connectionId);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/settings");
}

export async function updateAccount(accountId: string, form: FormData): Promise<void> {
  const portfolio = parsePortfolioId(String(form.get("portfolio_id") ?? ""));
  if (!portfolio.ok) throw new Error(portfolio.error);
  const name = String(form.get("display_name") ?? "").trim();
  const supabase = await createClient();
  const { error } = await supabase
    .from("accounts")
    .update({
      portfolio_id: portfolio.value,
      include_in_totals: form.get("include_in_totals") === "on",
      ...(name ? { display_name: name.slice(0, 100) } : {}),
    })
    .eq("id", accountId);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
