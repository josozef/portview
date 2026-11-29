import { classifyTransaction } from "@/lib/flows/classify";
import { addDays, isWeekend, marketDate } from "@/lib/dates";
import type { PortfolioProvider, ProviderPosition } from "@/lib/providers/types";

import type { FlowInput, PositionInput, SnapshotInput, SyncResult, SyncStore } from "./types";

const OVERLAP_DAYS = 7; // re-read recent transactions to catch late postings
const SANITY_TOLERANCE = 0.02;
const DEFAULT_LOOKBACK_DAYS = 730;

type Connection = { id: string; userId: string };

export function toPositionInput(p: ProviderPosition): PositionInput {
  return {
    symbol: p.symbol,
    description: p.description,
    kind: p.kind,
    units: p.units,
    price: p.price,
    multiplier: p.multiplier,
    marketValue: p.price === null ? null : p.units * p.price * p.multiplier,
    costBasisTotal: p.costBasisPerUnit === null ? null : p.units * p.costBasisPerUnit * p.multiplier,
    currency: p.currency,
    underlyingSymbol: p.underlyingSymbol ?? null,
    optionType: p.optionType ?? null,
    strike: p.strike ?? null,
    expirationDate: p.expirationDate ?? null,
    raw: p.raw,
  };
}

/** Mirror futures sweeps of `accountId` onto its linked manual futures account, if one exists. */
export async function mirrorFuturesSweeps(store: SyncStore, accountId: string, sweeps?: FlowInput[]): Promise<void> {
  const manualId = await store.findLinkedManualAccount(accountId);
  if (!manualId) return;
  const source = sweeps ?? (await store.listFuturesSweepFlows(accountId));
  await store.insertFlowsIfAbsent(
    source.map((f) => ({
      ...f,
      accountId: manualId,
      amount: f.amount === null ? null : -f.amount,
      externalTxnId: `mirror:${f.externalTxnId}`,
    })),
  );
}

export async function syncConnection(args: {
  store: SyncStore;
  provider: PortfolioProvider;
  connection: Connection;
  now: Date;
  backfill: boolean;
}): Promise<SyncResult> {
  const { store, provider, connection, now, backfill } = args;
  const startedAt = now.toISOString();
  const asOfDate = marketDate(now);
  const notes: string[] = [];
  let accountsSynced = 0;
  let historyAvailable: boolean | undefined;

  try {
    const lastSynced = await store.lastSyncedAt(connection.id);
    const accounts = await provider.listAccounts();

    // Accounts one at a time: SnapTrade allows 10 requests/min per account.
    for (const account of accounts) {
      const accountId = await store.upsertAccount({
        userId: connection.userId,
        connectionId: connection.id,
        externalId: account.externalId,
        institution: account.institution,
        displayName: account.displayName,
        accountType: account.accountType,
      });

      const [positions, balances] = await Promise.all([
        provider.getPositions(account.externalId),
        provider.getBalances(account.externalId),
      ]);
      const positionRows = positions.map(toPositionInput);
      const cash = balances.reduce((sum, b) => sum + b.cash, 0);
      // Cash equivalents (money market) are already inside `cash`.
      const securities = positionRows.filter((p) => p.kind !== "cash_equivalent").reduce((sum, p) => sum + (p.marketValue ?? 0), 0);
      const computed = cash + securities;
      const totalValue = account.netValue ?? computed;
      if (account.netValue && Math.abs(account.netValue - computed) / Math.abs(account.netValue) > SANITY_TOLERANCE) {
        notes.push(`${account.displayName}: net value ${account.netValue.toFixed(2)} differs from cash + positions ${computed.toFixed(2)}`);
      }

      // Backfill estimated history for dates before this sync's date.
      let wroteHistory = false;
      let historyStart: string | null = null;
      if (backfill) {
        const history = await provider.getValueHistory(account.externalId);
        historyAvailable = (historyAvailable ?? false) || history !== null;
        const rows: SnapshotInput[] = (history ?? [])
          .filter((h) => h.date < asOfDate && !isWeekend(h.date))
          .map((h) => ({
            accountId, asOfDate: h.date, totalValue: h.totalValue, cashValue: null,
            source: "backfill", isEstimated: true, isRebaseline: false,
          }));
        if (rows.length) {
          await store.insertSnapshotsIfAbsent(rows);
          wroteHistory = true;
          historyStart = rows.map((r) => r.asOfDate).sort()[0];
        }
      }

      const hasBackfill = wroteHistory || (await store.hasSnapshotWithSource(accountId, "backfill"));
      const hadSync = await store.hasSnapshotWithSource(accountId, "sync");
      await store.upsertSnapshot({
        accountId, asOfDate, totalValue, cashValue: cash, source: "sync", isEstimated: false,
        isRebaseline: hasBackfill && !hadSync,
      });
      await store.replacePositions(accountId, positionRows);

      // Cash flows.
      const since = historyStart
        ?? (lastSynced ? addDays(lastSynced.slice(0, 10), -OVERLAP_DAYS) : addDays(asOfDate, -DEFAULT_LOOKBACK_DAYS));
      const transactions = await provider.getTransactions(account.externalId, since);
      const priceBySymbol = new Map(positionRows.map((p) => [p.symbol, p.price]));
      const flows: FlowInput[] = [];
      const sweeps: FlowInput[] = [];
      for (const t of transactions) {
        const c = classifyTransaction(t, (symbol) => priceBySymbol.get(symbol) ?? null);
        if (!c) continue;
        const row: FlowInput = {
          accountId, flowDate: t.date, amount: c.amount, kind: c.kind, status: c.status,
          externalTxnId: t.externalId, description: t.description, raw: t.raw,
        };
        flows.push(row);
        if (c.isFuturesSweep) sweeps.push(row);
      }
      await store.insertFlowsIfAbsent(flows);
      if (sweeps.length) await mirrorFuturesSweeps(store, accountId, sweeps);
      accountsSynced++;
    }

    const finishedAt = new Date().toISOString();
    await store.setConnectionStatus(connection.id, "active", null, startedAt);
    await store.recordRun({
      connectionId: connection.id, startedAt, finishedAt, status: "ok", accountsSynced,
      error: notes.length ? notes.join("; ") : null,
    });
    return { connectionId: connection.id, ok: true, accountsSynced, notes, historyAvailable };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await store.setConnectionStatus(connection.id, "error", message);
    await store.recordRun({
      connectionId: connection.id, startedAt, finishedAt: new Date().toISOString(), status: "error", accountsSynced, error: message,
    });
    return { connectionId: connection.id, ok: false, accountsSynced, error: message, notes, historyAvailable };
  }
}

export async function syncAll(args: {
  store: SyncStore;
  connections: Connection[];
  providerFor: (connection: Connection) => PortfolioProvider;
  now: Date;
}): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  for (const connection of args.connections) {
    let provider: PortfolioProvider;
    try {
      provider = args.providerFor(connection);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await args.store.setConnectionStatus(connection.id, "error", message);
      results.push({ connectionId: connection.id, ok: false, accountsSynced: 0, error: message, notes: [] });
      continue;
    }
    results.push(await syncConnection({ store: args.store, provider, connection, now: args.now, backfill: false }));
  }
  return results;
}
