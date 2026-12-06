import { connection } from "next/server";
import "server-only";

import { classify, classKeyFor, manualAccountClass } from "@/lib/allocation/classify";
import { buildExposure, type ExposureInput, type ExposureSummary } from "@/lib/allocation/exposure";
import { loadClassLookup } from "@/lib/data/classes";
import { loadLookThroughData } from "@/lib/data/lookthrough";
import { buildLookThrough, type LookThrough, type LookThroughInput } from "@/lib/lookthrough/compute";
import { countFlowsNeedingReview } from "@/lib/data/flows";
import { includedTotal, loadAccounts, loadLatestSnapshots, loadPortfolios } from "@/lib/data/queries";
import { addDays, etToday } from "@/lib/dates";
import { portfolioTabs, type PortfolioLite } from "@/lib/portfolios/portfolios";
import { BENCHMARK_SYMBOLS, type PricePoint } from "@/lib/market/benchmarks";
import { buildDailySeries, type DailyPoint } from "@/lib/performance/series";
import type { createClient } from "@/lib/supabase/server";
import { ACTIVITY_DAYS, type ActivityPosition, type ActivityTrade } from "@/lib/insights/activity";
import type { Tables } from "@/types/database";

import { periodReturns, type DashboardReturns } from "./compute";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const PAGE = 1000;

/** Supabase caps a select at 1,000 rows; read every page. */
async function selectAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export type DashboardData = {
  /** Portfolios that have accounts, for the dashboard tabs. */
  portfolios: PortfolioLite[];
  accountCount: number;
  points: DailyPoint[];
  returns: DashboardReturns;
  /** Benchmark adjusted closes from a week before the series starts. */
  prices: Record<string, PricePoint[]>;
  /** 3-month T-bill rate (annual) over the same span. */
  riskFree: { date: string; annualRate: number }[];
  exposure: ExposureSummary;
  lookThrough: LookThrough;
  totalValue: number;
  connectionErrors: string[];
  flowsNeedingReview: number;
  unpricedFlows: number;
  today: string;
  /** Last 30 days of buys and sells plus today's positions (synced accounts), for the AI read. */
  activity: { trades: ActivityTrade[]; positions: ActivityPosition[] };
};

/** `portfolioId` null means all accounts. */
export async function loadDashboard(supabase: Supabase, portfolioId: string | null): Promise<DashboardData> {
  await connection(); // request time, not prerender: the date below must be today's
  const today = etToday(new Date());
  const [allAccounts, allPortfolios] = await Promise.all([loadAccounts(supabase), loadPortfolios(supabase)]);
  const portfolios = portfolioTabs(allPortfolios, allAccounts);
  const accounts = portfolioId ? allAccounts.filter((a) => a.portfolio_id === portfolioId) : allAccounts;
  const ids = accounts.map((a) => a.id);
  const includedIds = accounts.filter((a) => a.include_in_totals).map((a) => a.id);

  const [snapshots, flows, positions, latest, connections, flowsNeedingReview, trades] = await Promise.all([
    ids.length
      ? selectAll<Tables<"account_snapshots">>((from, to) =>
          supabase.from("account_snapshots").select("*").in("account_id", ids).order("as_of_date").order("account_id").range(from, to),
        )
      : [],
    ids.length
      ? selectAll<Tables<"cash_flows">>((from, to) =>
          supabase.from("cash_flows").select("*").in("account_id", ids).order("flow_date").order("id").range(from, to),
        )
      : [],
    includedIds.length
      ? selectAll<Tables<"positions">>((from, to) => supabase.from("positions").select("*").in("account_id", includedIds).order("id").range(from, to))
      : [],
    loadLatestSnapshots(supabase, ids),
    supabase.from("provider_connections_public").select("status, last_error"),
    countFlowsNeedingReview(supabase),
    includedIds.length
      ? selectAll<Tables<"trades">>((from, to) =>
          supabase.from("trades").select("*").in("account_id", includedIds).gte("trade_date", addDays(today, -ACTIVITY_DAYS)).order("id").range(from, to),
        )
      : [],
  ]);
  if (connections.error) throw new Error(connections.error.message);

  const points = buildDailySeries({
    accounts: accounts.map((a) => ({ id: a.id, source: a.source, includeInTotals: a.include_in_totals })),
    snapshots: snapshots.map((s) => ({
      accountId: s.account_id,
      date: s.as_of_date,
      totalValue: Number(s.total_value),
      isEstimated: s.is_estimated,
      isRebaseline: s.is_rebaseline,
    })),
    flows: flows.map((f) => ({
      accountId: f.account_id,
      date: f.flow_date,
      amount: f.amount === null ? null : Number(f.amount),
      kind: f.kind,
      status: f.status,
      externalTxnId: f.external_txn_id,
    })),
    start: "0000-01-01",
    end: today,
  });
  const returns = periodReturns(points, today);

  const prices: Record<string, PricePoint[]> = {};
  let riskFree: { date: string; annualRate: number }[] = [];
  const startDate = points[0]?.date;
  if (startDate) {
    const from = addDays(startDate, -7);
    const [rows, rates] = await Promise.all([
      selectAll<Tables<"benchmark_prices">>((lo, hi) =>
        supabase
          .from("benchmark_prices")
          .select("*")
          .in("symbol", BENCHMARK_SYMBOLS)
          .gte("price_date", from)
          .order("price_date")
          .order("symbol")
          .range(lo, hi),
      ),
      selectAll<Tables<"risk_free_rates">>((lo, hi) =>
        supabase.from("risk_free_rates").select("*").gte("rate_date", from).order("rate_date").range(lo, hi),
      ),
    ]);
    for (const r of rows) (prices[r.symbol] ??= []).push({ date: r.price_date, close: Number(r.adj_close) });
    riskFree = rates.map((r) => ({ date: r.rate_date, annualRate: Number(r.annual_rate) }));
  }

  // Exposure over the included accounts' latest values.
  const included = accounts.filter((a) => a.include_in_totals);
  const totalValue = includedTotal(accounts, latest);
  const manualIds = new Set(included.filter((a) => a.source === "manual").map((a) => a.id));
  // Manual accounts count by their entered value (below); their positions are reference only
  // (futures positions carry notional, not value).
  const inputs: ExposureInput[] = positions
    .filter((p) => !manualIds.has(p.account_id))
    .map((p) => ({
      symbol: p.symbol,
      kind: p.kind,
      description: p.description,
      underlying_symbol: p.underlying_symbol,
      option_type: p.option_type,
      expiration_date: p.expiration_date,
      market_value: p.market_value === null ? null : Number(p.market_value),
      units: Number(p.units),
    }));
  let cash = 0;
  for (const a of included) {
    const snap = latest.get(a.id);
    if (!snap) continue;
    if (a.source === "manual") {
      inputs.push({
        symbol: `manual:${a.id}`,
        label: a.display_name,
        kind: "other",
        description: null,
        underlying_symbol: null,
        option_type: null,
        market_value: Number(snap.total_value),
        classified: manualAccountClass(a),
      });
    } else {
      cash += Number(snap.cash_value ?? 0);
    }
  }
  const lookup = await loadClassLookup(supabase, inputs.filter((i) => !i.classified).map(classKeyFor));

  // Look inside equity funds and stocks (long positions; options excluded).
  const equityInputs: LookThroughInput[] = inputs.flatMap((i) => {
    if (!(i.kind === "stock" || i.kind === "etf" || i.kind === "mutual_fund") || i.classified || (i.market_value ?? 0) <= 0) return [];
    const c = classify(i, lookup);
    return c.assetClass === "equities" && c.direction === 1 ? [{ symbol: i.symbol, kind: i.kind, value: i.market_value ?? 0 }] : [];
  });
  const ltData = await loadLookThroughData(
    supabase,
    equityInputs.filter((i) => i.kind !== "stock").map((i) => i.symbol.trim().toUpperCase()),
    equityInputs.filter((i) => i.kind === "stock").map((i) => i.symbol.trim().toUpperCase()),
  );

  const includedSet = new Set(includedIds);
  return {
    portfolios,
    accountCount: accounts.length,
    points,
    returns,
    prices,
    riskFree,
    exposure: buildExposure(inputs, cash, totalValue, lookup),
    lookThrough: buildLookThrough(equityInputs, ltData.funds, ltData.profiles, ltData.benchmark, ltData.styleOf),
    totalValue,
    connectionErrors: (connections.data ?? []).filter((c) => c.status === "error").map((c) => c.last_error ?? "Sync failed"),
    flowsNeedingReview,
    unpricedFlows: flows.filter((f) => f.amount === null && f.status !== "ignored" && includedSet.has(f.account_id)).length,
    today,
    activity: {
      trades: trades
        .filter((t) => !manualIds.has(t.account_id))
        .map((t) => ({
          date: t.trade_date,
          symbol: t.symbol,
          instrumentKind: t.instrument_kind,
          action: t.action,
          units: Number(t.units),
          price: t.price === null ? null : Number(t.price),
          optionType: t.option_type,
          underlying: t.underlying_symbol,
        })),
      positions: positions
        .filter((p) => !manualIds.has(p.account_id))
        .map((p) => ({ symbol: p.symbol, units: Number(p.units), price: p.price === null ? null : Number(p.price) })),
    },
  };
}
