import "server-only";

import { Snaptrade, SnaptradeAuth } from "snaptrade-typescript-sdk";

import type { PortfolioProvider, ProviderAccount, ValuePoint } from "../types";
import { num, toAccountType, toPosition, toTransaction, type RawPosition, type RawTransaction } from "./normalize";

const PAGE_SIZE = 1000;

type RawAccount = {
  id: string;
  connection_id?: string;
  display_name?: string;
  raw_type?: string;
  net_value?: { amount?: number | string | null } | null;
};

/** SnapTrade via a personal API key (the key identifies the user; no userId/userSecret). */
export function createSnapTradeProvider(creds: { clientId: string; consumerKey: string }): PortfolioProvider {
  const client = new Snaptrade({ auth: SnaptradeAuth.personalApiKey(creds) });

  return {
    async listAccounts(): Promise<ProviderAccount[]> {
      const [accountsRes, connectionsRes] = await Promise.all([
        client.accountInformation.listAllUserAccounts(),
        client.connections.listBrokerageAuthorizations(),
      ]);
      const institutionByConnection = new Map(
        (connectionsRes.data ?? []).map((c) => [c.id, c.brokerage?.display_name ?? c.brokerage?.name ?? null]),
      );
      const results = (accountsRes.data as { results?: RawAccount[] }).results ?? [];
      return results.map((a) => ({
        externalId: a.id,
        institution: institutionByConnection.get(a.connection_id ?? "") ?? null,
        displayName: a.display_name ?? a.raw_type ?? "Account",
        rawType: a.raw_type ?? "",
        accountType: toAccountType(a.raw_type ?? ""),
        netValue: num(a.net_value?.amount ?? null),
      }));
    },

    async getPositions(accountId) {
      const res = await client.accountInformation.getAllAccountPositions({ accountId });
      return ((res.data.results ?? []) as unknown as RawPosition[]).map(toPosition);
    },

    async getBalances(accountId) {
      const res = await client.accountInformation.getUserAccountBalance({ accountId });
      return (res.data ?? []).map((b) => ({ cash: num(b.cash as number | null) ?? 0, currency: b.currency?.code ?? "USD" }));
    },

    async getTransactions(accountId, startDate) {
      const all: RawTransaction[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const res = await client.accountInformation.getAccountTransactions({ accountId, startDate, offset, limit: PAGE_SIZE });
        const page = res.data as unknown as { data?: RawTransaction[]; pagination?: { total?: number } };
        all.push(...(page.data ?? []));
        const total = page.pagination?.total ?? all.length;
        if (!page.data?.length || offset + PAGE_SIZE >= total) break;
      }
      return all.map(toTransaction);
    },

    async getValueHistory(accountId): Promise<ValuePoint[] | null> {
      try {
        const res = await client.accountInformation.getAccountBalanceHistory({ accountId });
        const history = (res.data as { history?: { date: string; total_value: string | number }[] }).history ?? [];
        return history
          .map((h) => ({ date: h.date.slice(0, 10), totalValue: num(h.total_value) }))
          .filter((h): h is ValuePoint => h.totalValue !== null);
      } catch (error) {
        const status = (error as { status?: number }).status;
        if (status && status >= 400 && status < 500) return null; // add-on not enabled
        throw error;
      }
    },

    async listDisabledConnectionIds() {
      const res = await client.connections.listBrokerageAuthorizations();
      return (res.data ?? []).filter((c) => c.disabled && c.id).map((c) => c.id as string);
    },

    async getConnectUrl({ reconnectConnectionId, returnUrl }) {
      const res = await client.authentication.loginSnapTradeUser({
        connectionType: "read",
        customRedirect: returnUrl,
        immediateRedirect: true,
        reconnect: reconnectConnectionId,
      });
      const url = (res.data as { redirectURI?: string }).redirectURI;
      if (!url) throw new Error("SnapTrade did not return a connection link.");
      return url;
    },

    async check() {
      await client.accountInformation.listAllUserAccounts();
    },
  };
}
