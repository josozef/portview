import type { AccountType, PositionKind } from "@/types/database";

export type ProviderAccount = {
  externalId: string;
  institution: string | null;
  displayName: string;
  rawType: string;
  accountType: AccountType;
  netValue: number | null;
};

export type ProviderPosition = {
  symbol: string;
  description: string | null;
  kind: PositionKind;
  units: number;
  price: number | null;
  multiplier: number;
  costBasisPerUnit: number | null;
  currency: string;
  underlyingSymbol?: string;
  optionType?: "call" | "put";
  strike?: number;
  expirationDate?: string;
  raw: unknown;
};

export type ProviderBalance = { cash: number; currency: string };

export type ProviderTransaction = {
  externalId: string;
  date: string; // YYYY-MM-DD
  type: string;
  description: string | null;
  amount: number | null;
  units: number | null;
  price: number | null;
  symbol: string | null;
  /** SnapTrade instrument kind ("cash", "stock", ...), or null when there is no instrument. */
  instrumentKind: string | null;
  /** Options only: call or put, and the underlying's symbol. */
  optionType?: "call" | "put";
  underlyingSymbol?: string;
  raw: unknown;
};

export type ValuePoint = { date: string; totalValue: number };

export interface PortfolioProvider {
  listAccounts(): Promise<ProviderAccount[]>;
  getPositions(externalAccountId: string): Promise<ProviderPosition[]>;
  getBalances(externalAccountId: string): Promise<ProviderBalance[]>;
  /** All transactions on or after startDate (YYYY-MM-DD); follows pagination. */
  getTransactions(externalAccountId: string, startDate: string): Promise<ProviderTransaction[]>;
  /** Estimated daily values; null when the provider's history add-on is disabled. */
  getValueHistory(externalAccountId: string): Promise<ValuePoint[] | null>;
  /** Provider-side ids of broken connections, for the reconnect flow. */
  listDisabledConnectionIds(): Promise<string[]>;
  getConnectUrl(opts: { reconnectConnectionId?: string; returnUrl: string }): Promise<string>;
  /** Throws when the credentials don't work. */
  check(): Promise<void>;
}
