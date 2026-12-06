import { describe, expect, it } from "vitest";

import type { PortfolioProvider, ProviderAccount, ProviderPosition, ProviderTransaction, ValuePoint } from "@/lib/providers/types";

import { FakeStore } from "./fake-store";
import { syncAll, syncConnection, toDividendInput, toTradeInput } from "./sync";

const NOW = new Date("2026-12-01T10:30:00Z"); // market date 2026-11-30
const conn = { id: "c1", userId: "u1" };

function position(p: Partial<ProviderPosition>): ProviderPosition {
  return { symbol: "X", description: null, kind: "stock", units: 1, price: 1, multiplier: 1, costBasisPerUnit: null, currency: "USD", raw: {}, ...p };
}

function fakeProvider(opts: {
  accounts?: ProviderAccount[];
  positions?: ProviderPosition[];
  cash?: number;
  transactions?: ProviderTransaction[];
  history?: ValuePoint[] | null;
  fail?: boolean;
  failTransactions?: boolean;
  sinceCalls?: string[];
}): PortfolioProvider {
  const fail = () => {
    if (opts.fail) throw new Error("Connection disabled by brokerage");
  };
  return {
    async listAccounts() {
      fail();
      return opts.accounts ?? [{ externalId: "e1", institution: "Schwab", displayName: "Brokerage", rawType: "investmentAccount", accountType: "brokerage", netValue: 11_181.55 }];
    },
    async getPositions() {
      return opts.positions ?? [
        position({ symbol: "QQQ C700", kind: "option", units: 5, price: 2.3631, multiplier: 100, costBasisPerUnit: 1.8651 }),
        position({ symbol: "MMF", kind: "cash_equivalent", units: 4000, price: 1 }),
      ];
    },
    async getBalances() {
      return [{ cash: opts.cash ?? 10_000, currency: "USD" }];
    },
    async getTransactions(_id, since) {
      opts.sinceCalls?.push(since);
      if (opts.failTransactions) throw new Error("Rate limited");
      return opts.transactions ?? [];
    },
    async getValueHistory() {
      return opts.history === undefined ? null : opts.history;
    },
    async listDisabledConnectionIds() {
      return [];
    },
    async getConnectUrl() {
      return "https://example.com";
    },
    async check() {},
  };
}

const sweep: ProviderTransaction = {
  externalId: "t-sweep", date: "2026-11-27", type: "SWEEP_OUT", description: "Sweep to Futures",
  amount: -3000, units: null, price: null, symbol: null, instrumentKind: "cash", raw: {},
};
const deposit: ProviderTransaction = {
  externalId: "t-deposit", date: "2026-11-27", type: "DEPOSIT", description: "ACH DEPOSIT",
  amount: -3000, units: null, price: null, symbol: null, instrumentKind: "cash", raw: {},
};

describe("syncConnection", () => {
  it("snapshot uses net value and excludes cash equivalents from the sanity sum", async () => {
    const store = new FakeStore();
    const result = await syncConnection({ store, provider: fakeProvider({}), connection: conn, now: NOW, backfill: false });
    expect(result.ok).toBe(true);
    const [snap] = store.snapshotsFor("acct-e1");
    expect(snap).toMatchObject({ asOfDate: "2026-11-30", totalValue: 11_181.55, cashValue: 10_000, source: "sync", isRebaseline: false });
    // 10,000 cash + 1,181.55 option = net value; the 4,000 money market must not be added again.
    expect(result.notes).toEqual([]);
  });

  it("notes a mismatch over 2% between net value and cash + positions", async () => {
    const store = new FakeStore();
    const result = await syncConnection({ store, provider: fakeProvider({ cash: 5_000 }), connection: conn, now: NOW, backfill: false });
    expect(result.notes[0]).toMatch(/differs/);
    expect(store.runs[0]).toMatchObject({ status: "ok", error: expect.stringMatching(/differs/) });
  });

  it("option market value applies multiplier", async () => {
    const store = new FakeStore();
    await syncConnection({ store, provider: fakeProvider({}), connection: conn, now: NOW, backfill: false });
    const option = store.positions.get("acct-e1")!.find((p) => p.kind === "option")!;
    expect(option.marketValue).toBeCloseTo(1181.55, 2);
    expect(option.costBasisTotal).toBeCloseTo(932.55, 2);
  });

  it("resync is idempotent", async () => {
    const store = new FakeStore();
    const provider = fakeProvider({ transactions: [deposit] });
    await syncConnection({ store, provider, connection: conn, now: NOW, backfill: false });
    await syncConnection({ store, provider, connection: conn, now: NOW, backfill: false });
    expect(store.snapshotsFor("acct-e1")).toHaveLength(1);
    expect(store.positions.get("acct-e1")).toHaveLength(2);
    expect(store.flows.size).toBe(1);
  });

  it("keeps a reviewed flow's status on re-sync", async () => {
    const store = new FakeStore();
    const provider = fakeProvider({ transactions: [deposit] });
    await syncConnection({ store, provider, connection: conn, now: NOW, backfill: false });
    const key = [...store.flows.keys()][0];
    store.flows.set(key, { ...store.flows.get(key)!, status: "ignored" });
    await syncConnection({ store, provider, connection: conn, now: NOW, backfill: false });
    expect(store.flows.get(key)!.status).toBe("ignored");
  });

  it("backfill never overwrites a sync row and skips dates on or after the sync date", async () => {
    const store = new FakeStore();
    await syncConnection({ store, provider: fakeProvider({}), connection: conn, now: new Date("2026-11-25T22:00:00Z"), backfill: false });
    const history = [
      { date: "2026-11-24", totalValue: 100 },
      { date: "2026-11-25", totalValue: 200 }, // has a sync row already
      { date: "2026-11-28", totalValue: 300 }, // Saturday: skipped
      { date: "2026-11-30", totalValue: 400 }, // same day as this sync: skipped
    ];
    await syncConnection({ store, provider: fakeProvider({ history }), connection: conn, now: NOW, backfill: true });
    const snaps = store.snapshotsFor("acct-e1");
    expect(snaps.map((s) => [s.asOfDate, s.source])).toEqual([
      ["2026-11-24", "backfill"],
      ["2026-11-25", "sync"],
      ["2026-11-30", "sync"],
    ]);
    expect(snaps[0].isEstimated).toBe(true);
  });

  it("first sync after backfill is a rebaseline", async () => {
    const store = new FakeStore();
    const history = [{ date: "2026-11-27", totalValue: 10_900 }];
    const result = await syncConnection({ store, provider: fakeProvider({ history }), connection: conn, now: NOW, backfill: true });
    expect(result.historyAvailable).toBe(true);
    expect(store.snapshotsFor("acct-e1").at(-1)).toMatchObject({ source: "sync", isRebaseline: true });
    await syncConnection({ store, provider: fakeProvider({}), connection: conn, now: new Date("2026-12-02T10:30:00Z"), backfill: false });
    expect(store.snapshotsFor("acct-e1").at(-1)).toMatchObject({ asOfDate: "2026-12-01", isRebaseline: false });
  });

  it("a second sync on the same market date keeps the rebaseline flag", async () => {
    const store = new FakeStore();
    const history = [{ date: "2026-11-27", totalValue: 10_900 }];
    await syncConnection({ store, provider: fakeProvider({ history }), connection: conn, now: NOW, backfill: true });
    await syncConnection({ store, provider: fakeProvider({}), connection: conn, now: NOW, backfill: false });
    expect(store.snapshotsFor("acct-e1").at(-1)).toMatchObject({ asOfDate: "2026-11-30", source: "sync", isRebaseline: true });
  });

  it("writes nothing for an account whose transactions fail to load", async () => {
    const store = new FakeStore();
    const result = await syncConnection({ store, provider: fakeProvider({ failTransactions: true }), connection: conn, now: NOW, backfill: false });
    expect(result.ok).toBe(false);
    expect(store.snapshotsFor("acct-e1")).toHaveLength(0);
    expect(store.positions.get("acct-e1")).toBeUndefined();
  });

  it("an empty value history counts as unavailable", async () => {
    const store = new FakeStore();
    const result = await syncConnection({ store, provider: fakeProvider({ history: [] }), connection: conn, now: NOW, backfill: true });
    expect(result.historyAvailable).toBe(false);
  });

  it("a later sync fills in history that wasn't ready at link time and flags the first sync row", async () => {
    const store = new FakeStore();
    await syncConnection({ store, provider: fakeProvider({ history: [] }), connection: conn, now: NOW, backfill: true });
    expect(store.snapshotsFor("acct-e1").at(-1)).toMatchObject({ asOfDate: "2026-11-30", isRebaseline: false });
    // Next nightly sync (no backfill requested): history is ready now.
    const history = [{ date: "2026-11-27", totalValue: 10_900 }, { date: "2026-11-30", totalValue: 11_000 }];
    await syncConnection({ store, provider: fakeProvider({ history }), connection: conn, now: new Date("2026-12-02T10:30:00Z"), backfill: false });
    const snaps = store.snapshotsFor("acct-e1");
    expect(snaps.map((s) => [s.asOfDate, s.source, s.isRebaseline])).toEqual([
      ["2026-11-27", "backfill", false],
      ["2026-11-30", "sync", true],
      ["2026-12-01", "sync", false],
    ]);
  });

  it("does not ask for history again once an account has it", async () => {
    const store = new FakeStore();
    const history = [{ date: "2026-11-27", totalValue: 10_900 }];
    await syncConnection({ store, provider: fakeProvider({ history }), connection: conn, now: NOW, backfill: true });
    let calls = 0;
    const provider = fakeProvider({});
    provider.getValueHistory = async () => (calls++, null);
    await syncConnection({ store, provider, connection: conn, now: new Date("2026-12-02T10:30:00Z"), backfill: false });
    expect(calls).toBe(0);
  });

  it("reports when value history is unavailable", async () => {
    const store = new FakeStore();
    const result = await syncConnection({ store, provider: fakeProvider({ history: null }), connection: conn, now: NOW, backfill: true });
    expect(result.historyAvailable).toBe(false);
    expect(store.snapshotsFor("acct-e1").at(-1)!.isRebaseline).toBe(false);
  });

  it("a futures sweep is not stored as a flow", async () => {
    const store = new FakeStore();
    await syncConnection({ store, provider: fakeProvider({ transactions: [sweep] }), connection: conn, now: NOW, backfill: false });
    expect(store.flows.size).toBe(0);
  });
});

describe("syncAll", () => {
  it("one failing connection does not stop others", async () => {
    const store = new FakeStore();
    const results = await syncAll({
      store,
      connections: [{ id: "bad", userId: "u1" }, { id: "good", userId: "u2" }],
      providerFor: (c) => fakeProvider({ fail: c.id === "bad", accounts: [{ externalId: `e-${c.id}`, institution: null, displayName: "A", rawType: "IRA", accountType: "ira", netValue: 100 }], positions: [], cash: 100 }),
      now: NOW,
    });
    expect(results.map((r) => r.ok)).toEqual([false, true]);
    expect(store.connections.get("bad")).toMatchObject({ status: "error", error: "Connection disabled by brokerage" });
    expect(store.connections.get("good")).toMatchObject({ status: "active", lastSyncedAt: NOW.toISOString() });
    expect(store.snapshotsFor("acct-e-bad")).toHaveLength(0);
    expect(store.snapshotsFor("acct-e-good")).toHaveLength(1);
    expect(store.runs.map((r) => r.status)).toEqual(["error", "ok"]);
  });

  it("a store error while recording a failure does not stop other connections", async () => {
    const store = new FakeStore();
    const original = store.recordRun.bind(store);
    store.recordRun = async (run) => {
      if (run.connectionId === "bad") throw new Error("db down");
      return original(run);
    };
    const results = await syncAll({
      store,
      connections: [{ id: "bad", userId: "u1" }, { id: "good", userId: "u2" }],
      providerFor: (c) => fakeProvider({ fail: c.id === "bad" }),
      now: NOW,
    });
    expect(results.map((r) => r.ok)).toEqual([false, true]);
    expect(results[0].error).toContain("db down");
  });
});

const txn = (t: Partial<ProviderTransaction>): ProviderTransaction => ({
  externalId: "t1", date: "2026-11-05", type: "DIVIDEND", description: "DIVIDEND RECEIVED", amount: 184.72,
  units: 0, price: null, symbol: "STOT", instrumentKind: "etf", raw: {}, ...t,
});

describe("toDividendInput", () => {
  it("maps a DIVIDEND transaction", () => {
    expect(toDividendInput(txn({}), "a1", "u1")).toMatchObject({
      accountId: "a1", userId: "u1", payDate: "2026-11-05", amount: 184.72, symbol: "STOT", externalTxnId: "t1",
    });
  });
  it.each([
    ["a reinvestment", txn({ type: "REI", amount: -184.72 })],
    ["a buy", txn({ type: "BUY" })],
    ["a dividend with no symbol", txn({ symbol: null })],
    ["a dividend with no amount", txn({ amount: null })],
  ])("ignores %s", (_label, t) => expect(toDividendInput(t, "a1", "u1")).toBeNull());
});

describe("dividend history", () => {
  const priorSync = () => {
    const store = new FakeStore();
    store.connections.set("c1", { status: "active", error: null, lastSyncedAt: "2026-11-28T10:00:00Z" });
    return store;
  };

  it("reloads 730 days of transactions the first time, stores dividends, and marks the account loaded", async () => {
    const store = priorSync();
    const sinceCalls: string[] = [];
    await syncConnection({ store, provider: fakeProvider({ transactions: [txn({})], sinceCalls }), connection: conn, now: NOW, backfill: false });
    expect(sinceCalls).toEqual(["2024-11-30"]);
    expect([...store.dividends.values()]).toHaveLength(1);
    expect(await store.dividendsLoadedAt("acct-e1")).toBe(NOW.toISOString());
  });

  it("uses the normal incremental window once loaded and doesn't duplicate dividends", async () => {
    const store = priorSync();
    const provider = fakeProvider({ transactions: [txn({})] });
    await syncConnection({ store, provider, connection: conn, now: NOW, backfill: false });
    const sinceCalls: string[] = [];
    await syncConnection({ store, provider: fakeProvider({ transactions: [txn({})], sinceCalls }), connection: conn, now: NOW, backfill: false });
    expect(sinceCalls).toEqual(["2026-11-24"]); // last synced (now) minus the 7-day overlap
    expect([...store.dividends.values()]).toHaveLength(1);
  });

  it("only records cash flows from the normal window during the reload", async () => {
    const store = priorSync();
    const old = txn({ externalId: "dep-old", type: "DEPOSIT", date: "2025-06-01", amount: 500, symbol: null, instrumentKind: null, description: "ACH DEPOSIT" });
    const recent = txn({ externalId: "dep-new", type: "DEPOSIT", date: "2026-11-25", amount: 700, symbol: null, instrumentKind: null, description: "ACH DEPOSIT" });
    await syncConnection({ store, provider: fakeProvider({ transactions: [old, recent, txn({ date: "2025-06-02" })] }), connection: conn, now: NOW, backfill: false });
    expect([...store.flows.values()].map((f) => f.externalTxnId)).toEqual(["dep-new"]);
    expect([...store.dividends.values()]).toHaveLength(1);
  });

  it("leaves the account unloaded when fetching transactions fails", async () => {
    const store = priorSync();
    await syncConnection({ store, provider: fakeProvider({ failTransactions: true }), connection: conn, now: NOW, backfill: false });
    expect(await store.dividendsLoadedAt("acct-e1")).toBeNull();
  });
});

describe("toTradeInput", () => {
  const buy = (t: Partial<ProviderTransaction>) => txn({ type: "BUY", units: 10, price: 25.5, amount: -255, ...t });
  it("keeps a buy with positive units and price", () => {
    expect(toTradeInput(buy({}), "a1", "u1")).toMatchObject({ action: "buy", symbol: "STOT", units: 10, price: 25.5, optionType: null });
  });
  it("records a sell's units as positive", () => {
    expect(toTradeInput(buy({ type: "SELL", units: -4 }), "a1", "u1")).toMatchObject({ action: "sell", units: 4 });
  });
  it("carries an option's type and underlying", () => {
    const t = buy({ symbol: "KRE  270115P00050000", instrumentKind: "option", optionType: "put", underlyingSymbol: "KRE" });
    expect(toTradeInput(t, "a1", "u1")).toMatchObject({ optionType: "put", underlyingSymbol: "KRE", instrumentKind: "option" });
  });
  it.each([
    ["a dividend", txn({})],
    ["a reinvestment", buy({ type: "REI" })],
    ["a cash sweep", buy({ instrumentKind: "cash", symbol: "USD" })],
    ["a buy with no units", buy({ units: null })],
  ])("ignores %s", (_l, t) => expect(toTradeInput(t, "a1", "u1")).toBeNull());
});

describe("recent trades", () => {
  const priorSync = () => {
    const store = new FakeStore();
    store.connections.set("c1", { status: "active", error: null, lastSyncedAt: "2026-11-28T10:00:00Z" });
    store.dividendsLoaded.set("acct-e1", "2026-11-01T00:00:00Z");
    return store;
  };
  const trade = (id: string, date: string) => txn({ externalId: id, type: "BUY", date, units: 5, price: 10 });

  it("loads the 30-day window once, keeps only trades inside it, and marks the account loaded", async () => {
    const store = priorSync();
    const sinceCalls: string[] = [];
    const transactions = [trade("old", "2026-10-15"), trade("new", "2026-11-20")];
    await syncConnection({ store, provider: fakeProvider({ transactions, sinceCalls }), connection: conn, now: NOW, backfill: false });
    expect(sinceCalls).toEqual(["2026-10-31"]);
    expect([...store.trades.values()].map((t) => t.externalTxnId)).toEqual(["new"]);
    expect(await store.tradesLoadedAt("acct-e1")).toBe(NOW.toISOString());
  });

  it("prunes trades that have aged out of the window", async () => {
    const store = priorSync();
    store.tradesLoaded.set("acct-e1", "2026-11-01T00:00:00Z");
    store.trades.set("acct-e1:aged", { accountId: "acct-e1", userId: "u1", tradeDate: "2026-10-30", symbol: "X", instrumentKind: "stock", action: "buy", units: 1, price: 1, optionType: null, underlyingSymbol: null, externalTxnId: "aged" });
    await syncConnection({ store, provider: fakeProvider({ transactions: [] }), connection: conn, now: NOW, backfill: false });
    expect(store.trades.size).toBe(0);
  });
});
