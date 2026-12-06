import { classifyTransaction } from "@/lib/flows/classify";
import { addDays, isWeekend, marketDate } from "@/lib/dates";
import type { PortfolioProvider, ProviderPosition, ProviderTransaction } from "@/lib/providers/types";

import type { DividendInput, FlowInput, PositionInput, SnapshotInput, SyncResult, SyncStore, TradeInput } from "./types";

const OVERLAP_DAYS = 7; // re-read recent transactions to catch late postings
const SANITY_TOLERANCE = 0.02;
const DEFAULT_LOOKBACK_DAYS = 730;
/** Trades are kept for this many days only (Joe chose a 30-day look-back for the AI read). */
export const TRADE_WINDOW_DAYS = 30;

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

/** A broker DIVIDEND transaction as a received dividend; null for anything else (REI is the reinvestment leg). */
export function toDividendInput(t: ProviderTransaction, accountId: string, userId: string): DividendInput | null {
  if (t.type.toUpperCase() !== "DIVIDEND" || !t.symbol || t.amount === null) return null;
  return {
    accountId, userId, payDate: t.date, symbol: t.symbol, amount: t.amount,
    externalTxnId: t.externalId, description: t.description, raw: t.raw,
  };
}

/** A broker buy or sell as a trade; null for anything else (dividend reinvestments, journals, sweeps). */
export function toTradeInput(t: ProviderTransaction, accountId: string, userId: string): TradeInput | null {
  const type = t.type.toUpperCase();
  const action = type === "BUY" || type.startsWith("BUY_") ? "buy" : type === "SELL" || type.startsWith("SELL_") ? "sell" : null;
  if (!action || !t.symbol || t.units === null || t.units === 0) return null;
  if (t.instrumentKind === "cash") return null;
  return {
    accountId, userId, tradeDate: t.date, symbol: t.symbol, instrumentKind: t.instrumentKind, action,
    units: Math.abs(t.units), price: t.price === null ? null : Math.abs(t.price),
    optionType: t.optionType ?? null, underlyingSymbol: t.underlyingSymbol ?? null, externalTxnId: t.externalId,
  };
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

      // Estimated history for dates before the account's first real value. Asked for at
      // link time and on every later sync until some arrives: an account linked before
      // the key was saved never sees the link redirect, and new connections can return
      // an empty history for a while. An empty history counts as unavailable.
      let historyRows: SnapshotInput[] = [];
      let firstSync: string | null = null;
      if (backfill || !(await store.hasSnapshotWithSource(accountId, "backfill"))) {
        const history = await provider.getValueHistory(account.externalId);
        historyAvailable = (historyAvailable ?? false) || (history?.length ?? 0) > 0;
        firstSync = await store.earliestSnapshotDate(accountId, "sync");
        const cutoff = firstSync && firstSync < asOfDate ? firstSync : asOfDate;
        historyRows = (history ?? [])
          .filter((h) => h.date < cutoff && !isWeekend(h.date))
          .map((h) => ({
            accountId, asOfDate: h.date, totalValue: h.totalValue, cashValue: null,
            source: "backfill", isEstimated: true, isRebaseline: false,
          }));
      }
      const historyStart = historyRows.length ? historyRows.map((r) => r.asOfDate).sort()[0] : null;

      // Fetch everything before writing anything, so a failure mid-account leaves no
      // snapshot without its flows (spec review focus #4).
      const flowsSince = historyStart
        ?? (lastSynced ? addDays(lastSynced.slice(0, 10), -OVERLAP_DAYS) : addDays(asOfDate, -DEFAULT_LOOKBACK_DAYS));
      // Dividends were discarded before they were stored: read the full lookback once per account.
      // Only dividends use the wider window; flows keep their own.
      const dividendsLoaded = await store.dividendsLoadedAt(accountId);
      const fullLookback = addDays(asOfDate, -DEFAULT_LOOKBACK_DAYS);
      const tradesLoaded = await store.tradesLoadedAt(accountId);
      const tradeWindowStart = addDays(asOfDate, -TRADE_WINDOW_DAYS);
      let since = !dividendsLoaded && fullLookback < flowsSince ? fullLookback : flowsSince;
      if (!tradesLoaded && tradeWindowStart < since) since = tradeWindowStart;
      const transactions = await provider.getTransactions(account.externalId, since);

      if (historyRows.length) {
        await store.insertSnapshotsIfAbsent(historyRows);
        // History arrived after real values: the first real value is where estimates end.
        if (firstSync && firstSync < asOfDate) await store.markRebaseline(accountId, firstSync);
      }
      const hasBackfill = historyRows.length > 0 || (await store.hasSnapshotWithSource(accountId, "backfill"));
      // Only a sync row from an earlier date ends the rebaseline; re-running the same
      // market date (evening link + morning cron, "Sync now") keeps the flag.
      const hadEarlierSync = await store.hasSnapshotWithSource(accountId, "sync", asOfDate);
      await store.upsertSnapshot({
        accountId, asOfDate, totalValue, cashValue: cash, source: "sync", isEstimated: false,
        isRebaseline: hasBackfill && !hadEarlierSync,
      });
      await store.replacePositions(accountId, positionRows);
      const priceBySymbol = new Map(positionRows.map((p) => [p.symbol, p.price]));
      const flows: FlowInput[] = [];
      for (const t of transactions) {
        if (t.date < flowsSince) continue;
        const c = classifyTransaction(t, (symbol) => priceBySymbol.get(symbol) ?? null);
        if (!c) continue;
        const row: FlowInput = {
          accountId, flowDate: t.date, amount: c.amount, kind: c.kind, status: c.status,
          externalTxnId: t.externalId, description: t.description, raw: t.raw,
        };
        flows.push(row);
      }
      await store.insertFlowsIfAbsent(flows);
      const dividends = transactions
        .map((t) => toDividendInput(t, accountId, connection.userId))
        .filter((d): d is DividendInput => d !== null);
      if (dividends.length) await store.insertDividendsIfAbsent(dividends);
      if (!dividendsLoaded) await store.markDividendsLoaded(accountId, startedAt);
      const trades = transactions
        .filter((t) => t.date >= tradeWindowStart)
        .map((t) => toTradeInput(t, accountId, connection.userId))
        .filter((d): d is TradeInput => d !== null);
      if (trades.length) await store.insertTradesIfAbsent(trades);
      await store.pruneTrades(accountId, tradeWindowStart);
      if (!tradesLoaded) await store.markTradesLoaded(accountId, startedAt);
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
    try {
      results.push(await syncConnection({ store: args.store, provider, connection, now: args.now, backfill: false }));
    } catch (e) {
      // syncConnection's own error path failed (e.g. the database is down); keep going.
      const message = e instanceof Error ? e.message : String(e);
      results.push({ connectionId: connection.id, ok: false, accountsSynced: 0, error: message, notes: [] });
    }
  }
  return results;
}
