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
  const { error } = await db.from("accounts").insert({
    user_id: userId,
    display_name: input.display_name,
    account_type: input.account_type,
    source: "manual",
    portfolio_id: input.portfolio_id ?? null,
  });
  if (error) return { error: error.message };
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

export type StatementRow = { accountId: string; asOfDate: string; totalValue: number };
const MAX_STATEMENT_ROWS = 400;

/**
 * Month-end values read from statements (in the browser; the files never leave it).
 * Same rules as one entered value: synced accounts only take dates before their first sync.
 */
export async function saveStatementValues(rows: StatementRow[]): Promise<ActionState & { saved?: number }> {
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_STATEMENT_ROWS) return { error: `Send 1 to ${MAX_STATEMENT_ROWS} values.` };
  const today = etToday(new Date());
  for (const r of rows) {
    if (typeof r.accountId !== "string" || typeof r.asOfDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.asOfDate) || r.asOfDate > today) {
      return { error: `Check the date ${String(r.asOfDate)}.` };
    }
    if (typeof r.totalValue !== "number" || !Number.isFinite(r.totalValue)) return { error: `Check the value for ${r.asOfDate}.` };
  }
  const userId = await requireUserId();
  const db = createAdminClient();
  const ids = [...new Set(rows.map((r) => r.accountId))];
  const { data: accounts, error } = await db.from("accounts").select("id, source").in("id", ids).eq("user_id", userId);
  if (error) return { error: error.message };
  const sourceOf = new Map((accounts ?? []).map((a) => [a.id, a.source]));
  if (sourceOf.size !== ids.length) return { error: "Account not found." };

  const firstSync = new Map<string, string | null>();
  for (const id of ids) {
    if (sourceOf.get(id) === "manual") continue;
    const { data: first, error: e } = await db.from("account_snapshots").select("as_of_date").eq("account_id", id).eq("source", "sync").order("as_of_date").limit(1);
    if (e) return { error: e.message };
    firstSync.set(id, first?.[0]?.as_of_date ?? null);
  }
  for (const r of rows) {
    const rejected = valueEntryError({ source: sourceOf.get(r.accountId)!, firstSyncDate: firstSync.get(r.accountId) ?? null, asOfDate: r.asOfDate });
    if (rejected) return { error: `${r.asOfDate}: ${rejected}` };
  }

  const { error: upsertError } = await db.from("account_snapshots").upsert(
    rows.map((r) => ({
      account_id: r.accountId,
      as_of_date: r.asOfDate,
      total_value: r.totalValue,
      cash_value: null,
      source: "manual" as const,
      is_estimated: false,
      is_rebaseline: false,
    })),
    { onConflict: "account_id,as_of_date" },
  );
  if (upsertError) return { error: upsertError.message };
  revalidatePath("/", "layout");
  return { ok: true, saved: rows.length };
}
