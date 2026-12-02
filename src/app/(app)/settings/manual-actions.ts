"use server";

import { revalidatePath } from "next/cache";

import { etToday } from "@/lib/dates";
import {
  manualPosition,
  parseManualAccount,
  parseManualValue,
  type ManualAccountInput,
  type ManualPositionRow,
  type ManualValueInput,
  valueEntryError,
} from "@/lib/manual/inputs";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSupabaseSyncStore } from "@/lib/sync/store";
import { mirrorFuturesSweeps } from "@/lib/sync/sync";
import { requireUserId } from "@/lib/sync/run-for-user";
import type { PositionKind } from "@/types/database";

import type { ActionState } from "./actions";

const POSITION_KINDS: PositionKind[] = ["stock", "etf", "mutual_fund", "bond", "option", "future", "cash_equivalent", "other"];
const MAX_POSITIONS = 200;

/** The signed-in user's manual account, or throws (rejects synced accounts and other users' accounts). */
async function ownManualAccount(accountId: string) {
  const userId = await requireUserId();
  const db = createAdminClient();
  const { data, error } = await db.from("accounts").select("id, source").eq("id", accountId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Account not found.");
  if (data.source !== "manual") throw new Error("Only manual accounts can be edited here.");
  return { db, userId };
}

const done = (): ActionState => {
  revalidatePath("/", "layout");
  return { ok: true };
};

export async function createManualAccount(input: ManualAccountInput): Promise<ActionState> {
  const userId = await requireUserId();
  const db = createAdminClient();

  if (input.linked_account_id) {
    const { data: linked, error } = await db
      .from("accounts")
      .select("id, source")
      .eq("id", input.linked_account_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { error: error.message };
    if (!linked || linked.source === "manual") return { error: "Choose one of your linked brokerage accounts to mirror." };
    const { count } = await db
      .from("accounts")
      .select("id", { count: "exact", head: true })
      .eq("linked_account_id", input.linked_account_id)
      .eq("source", "manual")
      .is("archived_at", null);
    if (count) return { error: "Another manual account already mirrors sweeps from that account." };
  }

  const { error } = await db.from("accounts").insert({
    user_id: userId,
    display_name: input.display_name,
    account_type: input.account_type,
    source: "manual",
    portfolio_id: input.portfolio_id ?? null,
    linked_account_id: input.linked_account_id ?? null,
  });
  if (error) return { error: error.message };

  // Sweeps the brokerage already reported get their mirror image now, not at the next sync.
  if (input.linked_account_id) await mirrorFuturesSweeps(createSupabaseSyncStore(db), input.linked_account_id);
  return done();
}

export async function createManualAccountForm(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseManualAccount(form);
  if (!parsed.ok) return { error: parsed.error };
  return createManualAccount(parsed.value);
}

/** Manual accounts: any date. Synced accounts: a starting value before their first sync (spec §6.4). */
export async function recordManualValue(accountId: string, input: ManualValueInput): Promise<ActionState> {
  const userId = await requireUserId();
  const db = createAdminClient();
  const { data: account, error: accountError } = await db.from("accounts").select("id, source").eq("id", accountId).eq("user_id", userId).maybeSingle();
  if (accountError) return { error: accountError.message };
  if (!account) return { error: "Account not found." };
  let firstSyncDate: string | null = null;
  if (account.source !== "manual") {
    const { data: first, error } = await db
      .from("account_snapshots")
      .select("as_of_date")
      .eq("account_id", accountId)
      .eq("source", "sync")
      .order("as_of_date")
      .limit(1);
    if (error) return { error: error.message };
    firstSyncDate = first?.[0]?.as_of_date ?? null;
  }
  const rejected = valueEntryError({ source: account.source, firstSyncDate, asOfDate: input.as_of_date });
  if (rejected) return { error: rejected };
  const { error } = await db.from("account_snapshots").upsert(
    {
      account_id: accountId,
      as_of_date: input.as_of_date,
      total_value: input.total_value,
      cash_value: input.cash_value ?? null,
      source: "manual",
      is_estimated: false,
      is_rebaseline: false,
    },
    { onConflict: "account_id,as_of_date" },
  );
  if (error) return { error: error.message };
  return done();
}

export async function recordManualValueForm(accountId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parseManualValue(form, etToday(new Date()));
  if (!parsed.ok) return { error: parsed.error };
  return recordManualValue(accountId, parsed.value);
}

/** Replace the account's positions. Market value is computed here, never taken from the browser. */
export async function replaceManualPositions(accountId: string, rows: ManualPositionRow[]): Promise<ActionState> {
  if (!Array.isArray(rows) || rows.length > MAX_POSITIONS) return { error: `Up to ${MAX_POSITIONS} positions.` };
  for (const r of rows) {
    const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n);
    if (typeof r.symbol !== "string" || !r.symbol.trim() || r.symbol.length > 40) return { error: "Every position needs a symbol (up to 40 characters)." };
    if (r.description != null && typeof r.description !== "string") return { error: `Check the description for ${r.symbol}.` };
    if (!POSITION_KINDS.includes(r.kind)) return { error: `Unknown kind for ${r.symbol}.` };
    if (!finite(r.units) || !finite(r.multiplier) || r.multiplier <= 0 || (r.price !== null && !finite(r.price))) {
      return { error: `Check the numbers for ${r.symbol}.` };
    }
  }
  const { db } = await ownManualAccount(accountId);
  await createSupabaseSyncStore(db).replacePositions(accountId, rows.map(manualPosition));
  return done();
}
