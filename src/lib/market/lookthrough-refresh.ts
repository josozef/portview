// No "server-only" here so scripts can use it; callers pass keys.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, FundHolding, PositionKind, TablesInsert } from "@/types/database";

import { refreshStamp, selectStaleSymbols } from "./dividends";
import { fetchEodhdFundamentals, parseFund, parseStock } from "./eodhd";

/** EODHD calls per nightly run (each costs 10 of the plan's 100,000 daily requests). */
export const LOOK_THROUGH_REFRESH_LIMIT = 100;
/** Always refreshed: its sector weights are the S&P 500 comparison. */
export const BENCHMARK_FUND = "SPY";
/**
 * Extra stock profiles per run for the style box: the S&P 500's holdings (the reference
 * universe) and the US holdings of funds you own. 300 profiles = 3,000 requests.
 */
export const STYLE_REFRESH_LIMIT = 300;
/** Per fund, US holdings until this share of the fund is covered (SPY: all of them). */
const STYLE_FUND_COVERAGE = 0.95;
const STYLE_CONCURRENCY = 5;

type FundRow = TablesInsert<"fund_exposures">;
type ProfileRow = TablesInsert<"security_profiles">;

export type LookThroughStore = {
  heldPositions(): Promise<{ symbol: string; kind: PositionKind }[]>;
  /** look_through flag per symbol from instrument_classes. */
  lookThroughFlags(symbols: string[]): Promise<Map<string, boolean>>;
  fundStamps(): Promise<Map<string, string | null>>;
  profileStamps(): Promise<Map<string, string | null>>;
  saveFund(symbol: string, row: FundRow): Promise<void>;
  saveProfile(symbol: string, row: ProfileRow): Promise<void>;
  /** Stored holdings of these funds. */
  fundHoldings(symbols: string[]): Promise<Map<string, FundHolding[]>>;
};

/**
 * Stocks whose style the style box needs, most important first: every US holding of SPY (the
 * reference universe), then each held fund's US holdings by weight until 95% of it is covered.
 */
export function styleUniverse(funds: string[], holdings: Map<string, FundHolding[]>): string[] {
  const out: string[] = [];
  const add = (h: FundHolding) => {
    if (h.region === "North America" && h.weight > 0) out.push(h.symbol.trim().toUpperCase());
  };
  for (const h of holdings.get(BENCHMARK_FUND) ?? []) add(h);
  for (const f of funds) {
    if (f === BENCHMARK_FUND) continue;
    let covered = 0;
    for (const h of [...(holdings.get(f) ?? [])].sort((a, b) => b.weight - a.weight)) {
      if (covered >= STYLE_FUND_COVERAGE) break;
      add(h);
      covered += Math.max(h.weight, 0);
    }
  }
  return [...new Set(out)];
}

const FUND_KINDS: PositionKind[] = ["etf", "mutual_fund"];

/**
 * Funds worth looking inside (flagged look_through, or not classified at all) and stocks held
 * directly, each due when never refreshed or a week old. SPY first, then funds, then stocks.
 */
export function selectLookThroughTargets(args: {
  positions: { symbol: string; kind: PositionKind }[];
  lookThrough: Map<string, boolean>;
  fundStamps: Map<string, string | null>;
  profileStamps: Map<string, string | null>;
  now: Date;
  limit: number;
}): { funds: string[]; stocks: string[] } {
  const norm = (s: string) => s.trim().toUpperCase();
  const fundSymbols = args.positions
    .filter((p) => FUND_KINDS.includes(p.kind))
    .map((p) => norm(p.symbol))
    .filter((s) => args.lookThrough.get(s) !== false);
  const stockSymbols = args.positions.filter((p) => p.kind === "stock").map((p) => norm(p.symbol));
  const due = selectStaleSymbols([BENCHMARK_FUND, ...fundSymbols], args.fundStamps, args.now, args.limit);
  const funds = due.includes(BENCHMARK_FUND) ? [BENCHMARK_FUND, ...due.filter((s) => s !== BENCHMARK_FUND)] : due;
  const stocks = selectStaleSymbols(stockSymbols, args.profileStamps, args.now, Math.max(0, args.limit - funds.length));
  return { funds, stocks };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Refresh fund look-through and stock profiles. Per-symbol failures are stamped, not thrown. */
export async function refreshLookThrough(
  store: LookThroughStore,
  apiKey: string,
  now: Date,
  fetcher: (symbol: string, apiKey: string) => Promise<unknown> = fetchEodhdFundamentals,
  opts: { deadline?: number; clock?: () => number } = {},
): Promise<{ refreshed: number; failed: number }> {
  const clock = opts.clock ?? Date.now;
  const timeUp = () => opts.deadline !== undefined && clock() >= opts.deadline;
  /** EODHD answers unknown symbols with `{}`; storing that would wipe the last good data. */
  const fetchChecked = async (symbol: string) => {
    const raw = await fetcher(symbol, apiKey);
    const general = raw && typeof raw === "object" ? (raw as { General?: unknown }).General : undefined;
    if (!general || typeof general !== "object") throw new Error(`EODHD empty response for ${symbol}`);
    return raw;
  };
  const positions = await store.heldPositions();
  const fundSymbols = positions.filter((p) => FUND_KINDS.includes(p.kind)).map((p) => p.symbol.trim().toUpperCase());
  const [lookThrough, fundStamps, profileStamps] = await Promise.all([
    store.lookThroughFlags([...new Set(fundSymbols)]),
    store.fundStamps(),
    store.profileStamps(),
  ]);
  const { funds, stocks } = selectLookThroughTargets({ positions, lookThrough, fundStamps, profileStamps, now, limit: LOOK_THROUGH_REFRESH_LIMIT });
  const heldFunds = [...new Set(fundSymbols)].filter((f) => lookThrough.get(f) !== false);
  const universe = styleUniverse(heldFunds, await store.fundHoldings([BENCHMARK_FUND, ...heldFunds]));
  const styleStocks = selectStaleSymbols(
    universe.filter((sym) => !stocks.includes(sym)),
    profileStamps,
    now,
    STYLE_REFRESH_LIMIT,
  );

  let refreshed = 0;
  let failed = 0;
  for (const symbol of funds) {
    if (timeUp()) return { refreshed, failed };
    try {
      const f = parseFund(await fetchChecked(symbol));
      await store.saveFund(symbol, {
        symbol,
        usable: f.usable,
        sector_weights: f.sectorWeights,
        region_weights: f.regionWeights,
        size_weights: f.sizeWeights,
        holdings: f.holdings,
        holdings_count: f.holdingsCount,
        source_updated_at: f.sourceUpdatedAt,
        refreshed_at: refreshStamp(now, false),
        last_error: null,
      });
      refreshed++;
    } catch (e) {
      await store.saveFund(symbol, { symbol, refreshed_at: refreshStamp(now, true), last_error: message(e) });
      failed++;
    }
  }
  const saveStock = async (symbol: string) => {
    try {
      const st = parseStock(await fetchChecked(symbol));
      await store.saveProfile(symbol, {
        symbol,
        name: st.name,
        sector: st.sector,
        industry: st.industry,
        country: st.country,
        region: st.region,
        market_cap: st.marketCap,
        ...st.style,
        refreshed_at: refreshStamp(now, false),
        last_error: null,
      });
      refreshed++;
    } catch (e) {
      await store.saveProfile(symbol, { symbol, refreshed_at: refreshStamp(now, true), last_error: message(e) });
      failed++;
    }
  };
  // Stocks a few at a time: the style universe is hundreds of symbols.
  const queue = [...stocks, ...styleStocks];
  const worker = async () => {
    while (queue.length && !timeUp()) await saveStock(queue.shift()!);
  };
  await Promise.all(Array.from({ length: STYLE_CONCURRENCY }, worker));
  return { refreshed, failed };
}

type Db = SupabaseClient<Database>;

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** The store over Supabase (service role). A failed fund keeps its last good data; only the stamp and error change. */
export function supabaseLookThroughStore(db: Db): LookThroughStore {
  return {
    heldPositions: async () => check(await db.from("positions").select("symbol, kind").in("kind", ["etf", "mutual_fund", "stock"])) ?? [],
    lookThroughFlags: async (symbols) => {
      if (!symbols.length) return new Map();
      const rows = check(await db.from("instrument_classes").select("symbol, look_through").in("symbol", symbols)) ?? [];
      return new Map(rows.map((r) => [r.symbol, r.look_through]));
    },
    fundStamps: async () => new Map((check(await db.from("fund_exposures").select("symbol, refreshed_at")) ?? []).map((r) => [r.symbol, r.refreshed_at])),
    profileStamps: async () =>
      new Map((check(await db.from("security_profiles").select("symbol, refreshed_at")) ?? []).map((r) => [r.symbol, r.refreshed_at])),
    saveFund: async (_symbol, row) => void check(await db.from("fund_exposures").upsert(row)),
    saveProfile: async (_symbol, row) => void check(await db.from("security_profiles").upsert(row)),
    fundHoldings: async (symbols) => {
      if (!symbols.length) return new Map();
      const rows = check(await db.from("fund_exposures").select("symbol, holdings").in("symbol", symbols)) ?? [];
      return new Map(rows.map((r) => [r.symbol, r.holdings ?? []]));
    },
  };
}
