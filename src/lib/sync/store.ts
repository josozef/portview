import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";

import type { DividendInput, FlowInput, PositionInput, SnapshotInput, SyncStore } from "./types";

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const snapshotRow = (s: SnapshotInput) => ({
  account_id: s.accountId,
  as_of_date: s.asOfDate,
  total_value: s.totalValue,
  cash_value: s.cashValue,
  source: s.source,
  is_estimated: s.isEstimated,
  is_rebaseline: s.isRebaseline,
});

export const flowRow = (f: FlowInput) => ({
  account_id: f.accountId,
  flow_date: f.flowDate,
  amount: f.amount,
  kind: f.kind,
  status: f.status,
  external_txn_id: f.externalTxnId,
  description: f.description,
  raw: f.raw,
});

const dividendRow = (d: DividendInput) => ({
  account_id: d.accountId,
  user_id: d.userId,
  pay_date: d.payDate,
  symbol: d.symbol,
  amount: d.amount,
  external_txn_id: d.externalTxnId,
  description: d.description,
  raw: d.raw,
});

export const positionRow = (accountId: string, p: PositionInput) => ({
  account_id: accountId,
  symbol: p.symbol,
  description: p.description,
  kind: p.kind,
  units: p.units,
  price: p.price,
  multiplier: p.multiplier,
  market_value: p.marketValue,
  cost_basis_total: p.costBasisTotal,
  currency: p.currency,
  underlying_symbol: p.underlyingSymbol,
  option_type: p.optionType,
  strike: p.strike,
  expiration_date: p.expirationDate,
  raw: p.raw,
});

/** SyncStore over Supabase with the service-role client (RLS bypassed; callers scope by user). */
export function createSupabaseSyncStore(db: AdminClient): SyncStore {
  return {
    async upsertAccount(input) {
      const existing = check(
        await db.from("accounts").select("id").eq("user_id", input.userId).eq("external_account_id", input.externalId).maybeSingle(),
      );
      if (existing) {
        check(await db.from("accounts").update({ connection_id: input.connectionId, institution: input.institution }).eq("id", existing.id));
        return existing.id;
      }
      const created = check(
        await db
          .from("accounts")
          .insert({
            user_id: input.userId,
            connection_id: input.connectionId,
            external_account_id: input.externalId,
            institution: input.institution,
            display_name: input.displayName.slice(0, 100) || "Account",
            account_type: input.accountType,
            source: "snaptrade",
          })
          .select("id")
          .single(),
      );
      if (!created) throw new Error("Account insert returned no row.");
      return created.id;
    },

    async upsertSnapshot(s) {
      check(await db.from("account_snapshots").upsert(snapshotRow(s), { onConflict: "account_id,as_of_date" }));
    },

    async insertSnapshotsIfAbsent(rows) {
      if (!rows.length) return;
      check(await db.from("account_snapshots").upsert(rows.map(snapshotRow), { onConflict: "account_id,as_of_date", ignoreDuplicates: true }));
    },

    async replacePositions(accountId, rows) {
      // Not one transaction over PostgREST; a failed insert leaves the account
      // empty until the next sync, which is visible and self-healing.
      check(await db.from("positions").delete().eq("account_id", accountId));
      if (rows.length) check(await db.from("positions").insert(rows.map((p) => positionRow(accountId, p))));
    },

    async insertFlowsIfAbsent(rows) {
      if (!rows.length) return;
      check(await db.from("cash_flows").upsert(rows.map(flowRow), { onConflict: "account_id,external_txn_id", ignoreDuplicates: true }));
    },

    async insertDividendsIfAbsent(rows) {
      if (!rows.length) return;
      check(await db.from("dividends").upsert(rows.map(dividendRow), { onConflict: "account_id,external_txn_id", ignoreDuplicates: true }));
    },

    async dividendsLoadedAt(accountId) {
      const data = check(await db.from("accounts").select("dividends_loaded_at").eq("id", accountId).maybeSingle());
      return data?.dividends_loaded_at ?? null;
    },

    async markDividendsLoaded(accountId, at) {
      check(await db.from("accounts").update({ dividends_loaded_at: at }).eq("id", accountId));
    },

    async hasSnapshotWithSource(accountId, source, before) {
      let query = db.from("account_snapshots").select("as_of_date", { count: "exact", head: true }).eq("account_id", accountId).eq("source", source);
      if (before) query = query.lt("as_of_date", before);
      const res = await query;
      if (res.error) throw new Error(res.error.message);
      return (res.count ?? 0) > 0;
    },

    async earliestSnapshotDate(accountId, source) {
      const row = check(
        await db.from("account_snapshots").select("as_of_date").eq("account_id", accountId).eq("source", source)
          .order("as_of_date", { ascending: true }).limit(1).maybeSingle(),
      );
      return row?.as_of_date ?? null;
    },

    async markRebaseline(accountId, asOfDate) {
      check(await db.from("account_snapshots").update({ is_rebaseline: true }).eq("account_id", accountId).eq("as_of_date", asOfDate));
    },

    async lastSyncedAt(connectionId) {
      const row = check(await db.from("provider_connections").select("last_synced_at").eq("id", connectionId).maybeSingle());
      return row?.last_synced_at ?? null;
    },

    async setConnectionStatus(id, status, error, syncedAt) {
      check(
        await db
          .from("provider_connections")
          .update({ status, last_error: error, ...(syncedAt ? { last_synced_at: syncedAt } : {}) })
          .eq("id", id),
      );
    },

    async recordRun(run) {
      check(
        await db.from("sync_runs").insert({
          connection_id: run.connectionId,
          started_at: run.startedAt,
          finished_at: run.finishedAt,
          status: run.status,
          accounts_synced: run.accountsSynced,
          error: run.error,
        }),
      );
    },

    async findLinkedManualAccount(accountId) {
      // Same owner only (also enforced by the composite foreign key).
      const owner = check(await db.from("accounts").select("user_id").eq("id", accountId).maybeSingle());
      if (!owner) return null;
      const rows = check(
        await db
          .from("accounts")
          .select("id")
          .eq("linked_account_id", accountId)
          .eq("user_id", owner.user_id)
          .eq("source", "manual")
          .is("archived_at", null)
          .order("created_at")
          .limit(1),
      );
      return rows?.[0]?.id ?? null;
    },

    async listFuturesSweepFlows(accountId) {
      const rows = check(
        await db.from("cash_flows").select("*").eq("account_id", accountId).eq("kind", "internal").not("external_txn_id", "like", "mirror:%"),
      );
      return (rows ?? []).map((r) => ({
        accountId: r.account_id,
        flowDate: r.flow_date,
        amount: r.amount === null ? null : Number(r.amount),
        kind: r.kind,
        status: r.status,
        externalTxnId: r.external_txn_id,
        description: r.description,
        raw: r.raw,
      }));
    },
  };
}
