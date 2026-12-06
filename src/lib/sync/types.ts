import type { AccountType, ConnectionStatus, FlowKind, FlowStatus, PositionKind, SnapshotSource } from "@/types/database";

export type SnapshotInput = {
  accountId: string;
  asOfDate: string;
  totalValue: number;
  cashValue: number | null;
  source: SnapshotSource;
  isEstimated: boolean;
  isRebaseline: boolean;
};

export type PositionInput = {
  symbol: string;
  description: string | null;
  kind: PositionKind;
  units: number;
  price: number | null;
  multiplier: number;
  marketValue: number | null;
  costBasisTotal: number | null;
  currency: string;
  underlyingSymbol: string | null;
  optionType: "call" | "put" | null;
  strike: number | null;
  expirationDate: string | null;
  raw: unknown;
};

export type FlowInput = {
  accountId: string;
  flowDate: string;
  amount: number | null;
  kind: FlowKind;
  status: FlowStatus;
  externalTxnId: string;
  description: string | null;
  raw: unknown;
};

export type DividendInput = {
  accountId: string;
  userId: string;
  payDate: string;
  symbol: string;
  amount: number;
  externalTxnId: string;
  description: string | null;
  raw: unknown;
};

export type TradeInput = {
  accountId: string;
  userId: string;
  tradeDate: string;
  symbol: string;
  instrumentKind: string | null;
  action: "buy" | "sell";
  units: number;
  price: number | null;
  optionType: "call" | "put" | null;
  underlyingSymbol: string | null;
  externalTxnId: string;
};

export type SyncRunInput = {
  connectionId: string;
  startedAt: string;
  finishedAt: string;
  status: "ok" | "error";
  accountsSynced: number;
  error: string | null;
};

export type AccountUpsert = {
  userId: string;
  connectionId: string;
  externalId: string;
  institution: string | null;
  displayName: string;
  accountType: AccountType;
};

export interface SyncStore {
  /** Insert or refresh a synced account; user edits (name, group, toggles) are kept. Returns its id. */
  upsertAccount(input: AccountUpsert): Promise<string>;
  /** Insert or replace the snapshot for (accountId, asOfDate). */
  upsertSnapshot(s: SnapshotInput): Promise<void>;
  /** Insert snapshots whose (accountId, asOfDate) doesn't exist yet; never overwrites. */
  insertSnapshotsIfAbsent(rows: SnapshotInput[]): Promise<void>;
  replacePositions(accountId: string, rows: PositionInput[]): Promise<void>;
  /** Insert flows; an existing (accountId, externalTxnId) is left untouched so reviews survive re-syncs. */
  insertFlowsIfAbsent(rows: FlowInput[]): Promise<void>;
  /** Insert dividends; an existing (accountId, externalTxnId) is left untouched. */
  insertDividendsIfAbsent(rows: DividendInput[]): Promise<void>;
  /** When the account's dividend history was first loaded, or null. */
  dividendsLoadedAt(accountId: string): Promise<string | null>;
  markDividendsLoaded(accountId: string, at: string): Promise<void>;
  /** Insert trades; an existing (accountId, externalTxnId) is left untouched. */
  insertTradesIfAbsent(rows: TradeInput[]): Promise<void>;
  /** Delete the account's trades dated before `before` (the rolling window). */
  pruneTrades(accountId: string, before: string): Promise<void>;
  /** When the account's recent trades were first loaded, or null. */
  tradesLoadedAt(accountId: string): Promise<string | null>;
  markTradesLoaded(accountId: string, at: string): Promise<void>;
  /** Whether the account has a snapshot from `source` (only dates before `before`, if given). */
  hasSnapshotWithSource(accountId: string, source: SnapshotInput["source"], before?: string): Promise<boolean>;
  /** Earliest as_of_date with a snapshot from `source`, or null. */
  earliestSnapshotDate(accountId: string, source: SnapshotInput["source"]): Promise<string | null>;
  /** Flag an existing snapshot as the point where estimated history ends. */
  markRebaseline(accountId: string, asOfDate: string): Promise<void>;
  lastSyncedAt(connectionId: string): Promise<string | null>;
  setConnectionStatus(id: string, status: ConnectionStatus, error: string | null, syncedAt?: string): Promise<void>;
  recordRun(run: SyncRunInput): Promise<void>;
}

export type SyncResult = {
  connectionId: string;
  ok: boolean;
  accountsSynced: number;
  error?: string;
  notes: string[];
  /** false when the value-history add-on is off (backfill only). */
  historyAvailable?: boolean;
};
