/**
 * Database types for supabase-js.
 *
 * Hand-written to match supabase/migrations for now. Once the Supabase project
 * exists, regenerate with:
 *   npx supabase gen types typescript --project-id <project-ref> > src/types/database.ts
 */

export type AccountType = "brokerage" | "ira" | "roth" | "hsa" | "futures" | "other";
export type AccountSource = "snaptrade" | "manual" | "csv";
export type SnapshotSource = "sync" | "backfill" | "manual" | "csv";
export type PositionKind =
  | "stock"
  | "etf"
  | "mutual_fund"
  | "bond"
  | "option"
  | "future"
  | "cash_equivalent"
  | "other";
export type FlowKind =
  | "deposit"
  | "withdrawal"
  | "transfer_in"
  | "transfer_out"
  | "securities_in"
  | "securities_out"
  | "internal";
export type FlowStatus = "auto" | "confirmed" | "ignored" | "needs_review";
export type ConnectionStatus = "active" | "error" | "disabled";
export type AssetClass = "equities" | "bonds" | "commodities" | "currencies" | "cash" | "other";
export type SubClass =
  | "precious_metals"
  | "industrial_metals"
  | "energy"
  | "softs_agriculture"
  | "broad_commodities"
  | "fiat"
  | "crypto";

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

type ProviderConnectionRow = {
  id: string;
  user_id: string;
  provider: "snaptrade";
  client_id: string;
  consumer_key_ciphertext: string;
  key_type: "personal" | "commercial";
  status: ConnectionStatus;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
};

type AccountRow = {
  id: string;
  user_id: string;
  connection_id: string | null;
  external_account_id: string | null;
  institution: string | null;
  display_name: string;
  account_type: AccountType;
  source: AccountSource;
  /** Superseded by portfolio_id (migration 20261201120000); unused, to be dropped. */
  group_name: string | null;
  portfolio_id: string | null;
  include_in_totals: boolean;
  linked_account_id: string | null;
  first_tracked_on: string | null;
  archived_at: string | null;
  dividends_loaded_at: string | null;
  /** When recent trades were first loaded (migration 20261208000000). */
  trades_loaded_at: string | null;
  /** Manual accounts: class for the whole account (migration 20261205000000). */
  asset_class: AssetClass | null;
  sub_class: SubClass | null;
  created_at: string;
};

type InstrumentClassRow = {
  symbol: string;
  asset_class: AssetClass;
  sub_class: SubClass | null;
  direction: 1 | -1;
  tags: string[];
  look_through: boolean;
  note: string | null;
};

type UserInstrumentClassRow = {
  user_id: string;
  symbol: string;
  asset_class: AssetClass;
  sub_class: SubClass | null;
  direction: 1 | -1;
  tags: string[];
  created_at: string;
};

export type ShownRegion = "North America" | "Europe" | "Japan" | "Asia Pacific ex-Japan" | "Emerging markets" | "Other";
export type FundHolding = { symbol: string; name: string | null; sector: string | null; region: ShownRegion | null; weight: number };
export type SizeWeights = { large: number; mid: number; small: number };

type FundExposureRow = {
  symbol: string;
  usable: boolean;
  /** Sector name → fraction of the fund's equity. */
  sector_weights: Record<string, number>;
  region_weights: Partial<Record<ShownRegion, number>>;
  size_weights: Partial<SizeWeights>;
  holdings: FundHolding[];
  holdings_count: number | null;
  source_updated_at: string | null;
  refreshed_at: string | null;
  last_error: string | null;
};

type SecurityProfileRow = {
  symbol: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  country: string | null;
  region: ShownRegion | null;
  market_cap: number | null;
  /** Style box inputs (EODHD Valuation / Highlights); growth and yield are fractions. */
  trailing_pe: number | null;
  forward_pe: number | null;
  price_book: number | null;
  price_sales: number | null;
  dividend_yield: number | null;
  revenue_growth: number | null;
  earnings_growth: number | null;
  refreshed_at: string | null;
  last_error: string | null;
};

type PortfolioRow = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
};

type AccountSnapshotRow = {
  account_id: string;
  as_of_date: string;
  total_value: number;
  cash_value: number | null;
  source: SnapshotSource;
  is_estimated: boolean;
  is_rebaseline: boolean;
  created_at: string;
};

type PositionRow = {
  id: string;
  account_id: string;
  symbol: string;
  description: string | null;
  kind: PositionKind;
  units: number;
  price: number | null;
  multiplier: number;
  market_value: number | null;
  cost_basis_total: number | null;
  currency: string;
  as_of: string;
  underlying_symbol: string | null;
  option_type: "call" | "put" | null;
  strike: number | null;
  expiration_date: string | null;
  raw: unknown;
};

type DividendRow = {
  id: string;
  account_id: string;
  user_id: string;
  pay_date: string;
  symbol: string;
  amount: number;
  external_txn_id: string;
  description: string | null;
  raw: unknown;
  created_at: string;
};

type TradeRow = {
  id: string;
  account_id: string;
  user_id: string;
  trade_date: string;
  symbol: string;
  instrument_kind: string | null;
  action: "buy" | "sell";
  units: number;
  price: number | null;
  option_type: "call" | "put" | null;
  underlying_symbol: string | null;
  external_txn_id: string;
  created_at: string;
};

type CashFlowRow = {
  id: string;
  account_id: string;
  flow_date: string;
  amount: number | null;
  kind: FlowKind;
  status: FlowStatus;
  external_txn_id: string;
  description: string | null;
  raw: unknown;
  created_at: string;
};

type SyncRunRow = {
  id: string;
  connection_id: string;
  started_at: string;
  finished_at: string | null;
  status: "ok" | "error";
  accounts_synced: number;
  error: string | null;
};

type PortfolioInsightRow = {
  user_id: string;
  scope: string;
  status: "ready" | "generating" | "failed";
  fingerprint: string | null;
  weights: unknown;
  knowledge_version: string | null;
  model: string | null;
  content: unknown;
  generated_at: string | null;
  started_at: string | null;
  error: string | null;
  refresh_day: string | null;
  refresh_count: number;
};

export type Database = {
  public: {
    Tables: {
      allowed_emails: Table<{ email: string }, "email">;
      provider_connections: Table<ProviderConnectionRow, "client_id" | "consumer_key_ciphertext">;
      accounts: Table<AccountRow, "display_name" | "source">;
      portfolios: Table<PortfolioRow, "name">;
      account_snapshots: Table<AccountSnapshotRow, "account_id" | "as_of_date" | "total_value" | "source">;
      positions: Table<PositionRow, "account_id" | "symbol" | "kind" | "units">;
      cash_flows: Table<CashFlowRow, "account_id" | "flow_date" | "kind" | "external_txn_id">;
      benchmark_prices: Table<{ symbol: string; price_date: string; adj_close: number }, "symbol" | "price_date" | "adj_close">;
      dividends: Table<DividendRow, "account_id" | "pay_date" | "symbol" | "amount" | "external_txn_id">;
      trades: Table<TradeRow, "account_id" | "trade_date" | "symbol" | "action" | "units" | "external_txn_id">;
      dividend_events: Table<{ symbol: string; ex_date: string; amount_per_share: number }, "symbol" | "ex_date" | "amount_per_share">;
      dividend_symbols: Table<{ symbol: string; refreshed_at: string | null; last_error: string | null }, "symbol">;
      risk_free_rates: Table<{ rate_date: string; annual_rate: number }, "rate_date" | "annual_rate">;
      sync_runs: Table<SyncRunRow, "connection_id" | "status">;
      instrument_classes: Table<InstrumentClassRow, "symbol" | "asset_class">;
      user_instrument_classes: Table<UserInstrumentClassRow, "symbol" | "asset_class">;
      fund_exposures: Table<FundExposureRow, "symbol">;
      security_profiles: Table<SecurityProfileRow, "symbol">;
      portfolio_insights: Table<PortfolioInsightRow, "user_id" | "scope" | "status">;
      user_preferences: Table<{ user_id: string; ai_insights_enabled: boolean }, "user_id">;
    };
    Views: {
      provider_connections_public: {
        Row: Omit<ProviderConnectionRow, "consumer_key_ciphertext">;
        Relationships: [];
      };
    };
    Functions: {
      current_user_is_allowed: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: {
      account_type: AccountType;
      account_source: AccountSource;
      snapshot_source: SnapshotSource;
      position_kind: PositionKind;
      flow_kind: FlowKind;
      flow_status: FlowStatus;
      connection_status: ConnectionStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type Views<T extends keyof Database["public"]["Views"]> =
  Database["public"]["Views"][T]["Row"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
