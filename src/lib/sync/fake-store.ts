// In-memory SyncStore for tests.
import type { AccountUpsert, DividendInput, FlowInput, PositionInput, SnapshotInput, SyncRunInput, SyncStore } from "./types";
import type { ConnectionStatus } from "@/types/database";

export class FakeStore implements SyncStore {
  accounts = new Map<string, AccountUpsert & { id: string; linkedAccountId?: string; source: "snaptrade" | "manual" }>();
  snapshots = new Map<string, SnapshotInput>();
  positions = new Map<string, PositionInput[]>();
  flows = new Map<string, FlowInput>();
  runs: SyncRunInput[] = [];
  dividends = new Map<string, DividendInput>();
  dividendsLoaded = new Map<string, string>();
  connections = new Map<string, { status: ConnectionStatus; error: string | null; lastSyncedAt: string | null }>();

  private key(...parts: string[]) {
    return parts.join("|");
  }

  addManualAccount(id: string, linkedAccountId: string) {
    this.accounts.set(id, {
      id, linkedAccountId, source: "manual", userId: "u1", connectionId: "", externalId: id,
      institution: null, displayName: "Futures", accountType: "futures",
    });
  }

  async upsertAccount(input: AccountUpsert) {
    const existing = [...this.accounts.values()].find((a) => a.userId === input.userId && a.externalId === input.externalId);
    if (existing) return existing.id;
    const id = `acct-${input.externalId}`;
    this.accounts.set(id, { ...input, id, source: "snaptrade" });
    return id;
  }
  async upsertSnapshot(s: SnapshotInput) {
    this.snapshots.set(this.key(s.accountId, s.asOfDate), s);
  }
  async insertSnapshotsIfAbsent(rows: SnapshotInput[]) {
    for (const s of rows) if (!this.snapshots.has(this.key(s.accountId, s.asOfDate))) this.snapshots.set(this.key(s.accountId, s.asOfDate), s);
  }
  async replacePositions(accountId: string, rows: PositionInput[]) {
    this.positions.set(accountId, rows);
  }
  async insertFlowsIfAbsent(rows: FlowInput[]) {
    for (const f of rows) if (!this.flows.has(this.key(f.accountId, f.externalTxnId))) this.flows.set(this.key(f.accountId, f.externalTxnId), f);
  }
  async insertDividendsIfAbsent(rows: DividendInput[]) {
    for (const d of rows) {
      const k = this.key(d.accountId, d.externalTxnId);
      if (!this.dividends.has(k)) this.dividends.set(k, d);
    }
  }
  async dividendsLoadedAt(accountId: string) {
    return this.dividendsLoaded.get(accountId) ?? null;
  }
  async markDividendsLoaded(accountId: string, at: string) {
    this.dividendsLoaded.set(accountId, at);
  }
  async hasSnapshotWithSource(accountId: string, source: SnapshotInput["source"], before?: string) {
    return [...this.snapshots.values()].some((s) => s.accountId === accountId && s.source === source && (!before || s.asOfDate < before));
  }
  async earliestSnapshotDate(accountId: string, source: SnapshotInput["source"]) {
    return this.snapshotsFor(accountId).find((s) => s.source === source)?.asOfDate ?? null;
  }
  async markRebaseline(accountId: string, asOfDate: string) {
    const s = this.snapshots.get(this.key(accountId, asOfDate));
    if (s) this.snapshots.set(this.key(accountId, asOfDate), { ...s, isRebaseline: true });
  }
  async lastSyncedAt(connectionId: string) {
    return this.connections.get(connectionId)?.lastSyncedAt ?? null;
  }
  async setConnectionStatus(id: string, status: ConnectionStatus, error: string | null, syncedAt?: string) {
    const prev = this.connections.get(id);
    this.connections.set(id, { status, error, lastSyncedAt: syncedAt ?? prev?.lastSyncedAt ?? null });
  }
  async recordRun(run: SyncRunInput) {
    this.runs.push(run);
  }
  async findLinkedManualAccount(accountId: string) {
    return [...this.accounts.values()].find((a) => a.source === "manual" && a.linkedAccountId === accountId)?.id ?? null;
  }
  async listFuturesSweepFlows(accountId: string) {
    return [...this.flows.values()].filter(
      (f) => f.accountId === accountId && f.kind === "internal" && !f.externalTxnId.startsWith("mirror:"),
    );
  }
  snapshotsFor(accountId: string) {
    return [...this.snapshots.values()].filter((s) => s.accountId === accountId).sort((a, b) => a.asOfDate.localeCompare(b.asOfDate));
  }
}
