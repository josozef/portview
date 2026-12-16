/**
 * Made-up portfolio used only for the marketing screenshots (`/demo-screens`, dev only).
 * Every account, position and amount here is invented; none of it comes from a real user.
 */
import type { GroupHeader } from "@/components/holdings/holdings-table";
import { makeLookup } from "@/lib/allocation/classify";
import { buildExposure, type ExposureSummary } from "@/lib/allocation/exposure";
import type { DashboardReturns } from "@/lib/dashboard/compute";
import { buildPerformance, type Performance } from "@/lib/dashboard/performance";
import type { PricePoint } from "@/lib/market/benchmarks";
import type { DividendRow, Frequency, YearTotals } from "@/lib/dividends/compute";
import { rowClass } from "@/lib/holdings/classes";
import type { HoldingRow } from "@/lib/holdings/rows";
import { buildLookThrough, type FundLite, type LookThrough, type ProfileLite, type StockStyle } from "@/lib/lookthrough/compute";
import type { Tables } from "@/types/database";
import { formatCurrency } from "@/lib/utils";

export const DEMO_TODAY = "2026-11-27";
const YTD_BASE = "2025-12-31";

/** Small seeded PRNG so the chart is identical on every run. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weekdays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** A daily value series from Dec 31 to today: a random walk with a spring dip, scaled to the start and end values. */
export function demoChartPoints(): { date: string; value: number; estimated: boolean }[] {
  const START_VALUE = Math.round(END_VALUE / 1.16);
  const dates = weekdays(YTD_BASE, DEMO_TODAY);
  const rand = mulberry32(20261127);
  const raw: number[] = [1];
  for (let i = 1; i < dates.length; i++) {
    const t = i / dates.length;
    const drift = t > 0.22 && t < 0.3 ? -0.0042 : 0.0007; // a sell-off in late March
    raw.push(raw[i - 1] * (1 + drift + (rand() - 0.5) * 0.017));
  }
  // Bend the walk so it lands exactly on END_VALUE without changing its shape much.
  const last = raw[raw.length - 1];
  const target = END_VALUE / START_VALUE;
  return dates.map((date, i) => {
    const t = i / (dates.length - 1);
    const value = START_VALUE * raw[i] * (target / last) ** t;
    return { date, value: Math.round(value * 100) / 100, estimated: false };
  });
}

/** A made-up adjusted-close walk over the same dates, ending `total` above where it started. */
function demoPrices(seed: number, total: number, wobble: number): PricePoint[] {
  const dates = weekdays(YTD_BASE, DEMO_TODAY);
  const rand = mulberry32(seed);
  const raw: number[] = [100];
  for (let i = 1; i < dates.length; i++) raw.push(raw[i - 1] * (1 + 0.0005 + (rand() - 0.5) * wobble));
  const bend = (1 + total) / (raw[raw.length - 1] / 100);
  return dates.map((date, i) => ({ date, close: raw[i] * bend ** (i / (dates.length - 1)) }));
}

// ---------------------------------------------------------------------------
// Accounts and positions

type DemoAccount = { id: string; name: string; portfolio: string; cash: number };

const ACCOUNTS: DemoAccount[] = [
  { id: "acct-brokerage", name: "Fidelity Brokerage", portfolio: "Long term", cash: 8_214.55 },
  { id: "acct-roth", name: "Fidelity Roth IRA", portfolio: "Long term", cash: 1_102.18 },
  { id: "acct-trading", name: "Schwab Trading IRA", portfolio: "Active", cash: 21_640.9 },
];

type Seed = {
  account: string;
  symbol: string;
  description: string | null;
  kind: HoldingRow["kind"];
  units: number;
  price: number;
  cost: number;
  option?: { underlying: string; type: "call" | "put"; strike: number; expiration: string };
};

const SEEDS: Seed[] = [
  { account: "acct-brokerage", symbol: "VTI", description: "Vanguard Total Stock Market ETF", kind: "etf", units: 412, price: 318.42, cost: 98_640 },
  {
    account: "acct-brokerage",
    symbol: "VXUS",
    description: "Vanguard Total International Stock ETF",
    kind: "etf",
    units: 640,
    price: 71.85,
    cost: 39_920,
  },
  { account: "acct-brokerage", symbol: "AAPL", description: "Apple Inc.", kind: "stock", units: 85, price: 241.6, cost: 13_175 },
  { account: "acct-brokerage", symbol: "MSFT", description: "Microsoft Corp.", kind: "stock", units: 40, price: 488.3, cost: 15_420 },
  { account: "acct-roth", symbol: "SCHD", description: "Schwab US Dividend Equity ETF", kind: "etf", units: 1_150, price: 29.12, cost: 30_475 },
  { account: "acct-roth", symbol: "BND", description: "Vanguard Total Bond Market ETF", kind: "etf", units: 420, price: 74.36, cost: 31_710 },
  { account: "acct-roth", symbol: "VNQ", description: "Vanguard Real Estate ETF", kind: "etf", units: 115, price: 93.4, cost: 10_350 },
  { account: "acct-trading", symbol: "NVDA", description: "NVIDIA Corp.", kind: "stock", units: 160, price: 176.25, cost: 19_840 },
  { account: "acct-trading", symbol: "QQQ", description: "Invesco QQQ Trust", kind: "etf", units: 45, price: 598.7, cost: 23_310 },
  { account: "acct-trading", symbol: "GLD", description: "SPDR Gold Shares", kind: "etf", units: 48, price: 382.1, cost: 14_900 },
  { account: "acct-trading", symbol: "IBIT", description: "iShares Bitcoin Trust ETF", kind: "etf", units: 150, price: 52.4, cost: 6_300 },
  {
    account: "acct-trading",
    symbol: "SPY 270115C00700000",
    description: null,
    kind: "option",
    units: 4,
    price: 14.85,
    cost: 4_920,
    option: { underlying: "SPY", type: "call", strike: 700, expiration: "2027-01-15" },
  },
  {
    account: "acct-trading",
    symbol: "NVDA 261218P00160000",
    description: null,
    kind: "option",
    units: -3,
    price: 3.4,
    cost: -1_665,
    option: { underlying: "NVDA", type: "put", strike: 160, expiration: "2026-12-18" },
  },
];

const daysUntil = (date: string) => Math.round((Date.parse(date) - Date.parse(DEMO_TODAY)) / 86_400_000);

function buildRows(): HoldingRow[] {
  const rows = SEEDS.map((s, i) => {
    const multiplier = s.kind === "option" ? 100 : 1;
    const marketValue = Math.round(s.units * s.price * multiplier * 100) / 100;
    const unrealized = Math.round((marketValue - s.cost) * 100) / 100;
    const account = ACCOUNTS.find((a) => a.id === s.account)!;
    return {
      id: `demo-${i}`,
      accountId: account.id,
      accountName: account.name,
      accountMask: "Account",
      symbol: s.symbol,
      description: s.description,
      kind: s.kind,
      units: s.units,
      price: s.price,
      marketValue,
      costBasis: s.cost,
      unrealized,
      unrealizedPct: s.cost ? unrealized / Math.abs(s.cost) : null,
      weight: 0,
      option: s.option ? { ...s.option, dte: daysUntil(s.option.expiration) } : undefined,
    };
  });
  const total = rows.reduce((sum, r) => sum + (r.marketValue ?? 0), 0) + ACCOUNTS.reduce((sum, a) => sum + a.cash, 0);
  return rows
    .map((r) => ({ ...r, weight: (r.marketValue ?? 0) / total }))
    .sort((a, b) => Math.abs(b.marketValue ?? 0) - Math.abs(a.marketValue ?? 0));
}

export const demoHoldingRows = buildRows();

/** Total value: every position plus every account's cash, so all screens agree. */
const END_VALUE = Math.round((demoHoldingRows.reduce((s, r) => s + (r.marketValue ?? 0), 0) + ACCOUNTS.reduce((s, a) => s + a.cash, 0)) * 100) / 100;

export const demoTotals = {
  totalValue: END_VALUE,
  change: 1_836.27,
  changePct: 0.004808,
  ytdTwr: 0.1284,
  ytdGain: 43_918.62,
};

export const demoReturns: DashboardReturns = {
  latest: { date: DEMO_TODAY, value: END_VALUE, change: demoTotals.change, changePct: demoTotals.changePct },
  ytd: { start: YTD_BASE, end: DEMO_TODAY, twr: demoTotals.ytdTwr, dollarGain: demoTotals.ytdGain, estimated: false, incomplete: false },
  sinceStart: { start: "2024-12-31", end: DEMO_TODAY, twr: 0.3127, dollarGain: 109_884.5, estimated: false, incomplete: false },
};

function accountValue(id: string): number {
  const account = ACCOUNTS.find((a) => a.id === id)!;
  return demoHoldingRows.filter((r) => r.accountId === id).reduce((s, r) => s + (r.marketValue ?? 0), account.cash);
}

export function demoGroupsByAccount<R extends HoldingRow>(rows: R[]): GroupHeader<R>[] {
  return ACCOUNTS.map((a) => ({
    key: a.id,
    label: a.name,
    detail: `${formatCurrency(accountValue(a.id))} · cash ${formatCurrency(a.cash)}`,
    rows: rows.filter((r) => r.accountId === a.id),
  }));
}

const DEMO_CLASSES = makeLookup(
  [
    { symbol: "BND", asset_class: "bonds", sub_class: null, direction: 1, tags: [] },
    { symbol: "GLD", asset_class: "commodities", sub_class: "precious_metals", direction: 1, tags: [] },
    { symbol: "IBIT", asset_class: "currencies", sub_class: "crypto", direction: 1, tags: [] },
    ...["VTI", "VXUS", "SCHD", "VNQ", "QQQ", "SPY"].map((symbol) => ({
      symbol,
      asset_class: "equities" as const,
      sub_class: null,
      direction: 1 as const,
      tags: [],
    })),
  ],
  [],
);

export const demoExposure: ExposureSummary = (() => {
  const cash = ACCOUNTS.reduce((s, a) => s + a.cash, 0);
  const total = demoHoldingRows.reduce((s, r) => s + (r.marketValue ?? 0), 0) + cash;
  const inputs = demoHoldingRows.map((r) => ({
    symbol: r.symbol,
    kind: r.kind,
    description: r.description,
    underlying_symbol: r.option?.underlying ?? null,
    option_type: r.option?.type ?? null,
    market_value: r.marketValue,
  }));
  return buildExposure(inputs, cash, total, DEMO_CLASSES);
})();

// ---------------------------------------------------------------------------
// Look-through (made-up fund weights; not real fund data)

function demoFund(
  symbol: string,
  sectors: Record<string, number>,
  regions: FundLite["region_weights"],
  size: FundLite["size_weights"],
  holdings: [string, string, string, number][],
): FundLite {
  return {
    symbol,
    usable: true,
    sector_weights: sectors,
    region_weights: regions,
    size_weights: size,
    holdings: holdings.map(([s, name, sector, weight]) => ({ symbol: s, name, sector, region: "North America" as const, weight })),
    source_updated_at: "2026-11-26",
  };
}

const DEMO_US_SECTORS = {
  Technology: 0.31,
  "Financial Services": 0.13,
  Healthcare: 0.1,
  "Consumer Cyclical": 0.1,
  "Communication Services": 0.09,
  Industrials: 0.08,
  "Consumer Defensive": 0.06,
  Energy: 0.04,
  Utilities: 0.03,
  "Real Estate": 0.03,
  "Basic Materials": 0.03,
};

const DEMO_FUNDS: FundLite[] = [
  demoFund("SPY", DEMO_US_SECTORS, { "North America": 0.99, Europe: 0.01 }, { large: 0.88, mid: 0.12, small: 0 }, [
    ["NVDA", "NVIDIA Corp.", "Technology", 0.07],
    ["AAPL", "Apple Inc.", "Technology", 0.065],
    ["MSFT", "Microsoft Corp.", "Technology", 0.06],
  ]),
  demoFund(
    "VTI",
    { ...DEMO_US_SECTORS, Technology: 0.29, Industrials: 0.1 },
    { "North America": 0.99, Europe: 0.01 },
    { large: 0.74, mid: 0.18, small: 0.08 },
    [
      ["NVDA", "NVIDIA Corp.", "Technology", 0.06],
      ["AAPL", "Apple Inc.", "Technology", 0.055],
      ["MSFT", "Microsoft Corp.", "Technology", 0.05],
      ["AMZN", "Amazon.com Inc.", "Consumer Cyclical", 0.035],
    ],
  ),
  demoFund(
    "VXUS",
    {
      "Financial Services": 0.22,
      Industrials: 0.15,
      Technology: 0.14,
      "Consumer Cyclical": 0.1,
      Healthcare: 0.08,
      "Basic Materials": 0.07,
      "Consumer Defensive": 0.07,
      "Communication Services": 0.06,
      Energy: 0.05,
      Utilities: 0.03,
      "Real Estate": 0.03,
    },
    { Europe: 0.4, Japan: 0.15, "Asia Pacific ex-Japan": 0.12, "Emerging markets": 0.25, "North America": 0.08 },
    { large: 0.78, mid: 0.17, small: 0.05 },
    [
      ["TSM", "Taiwan Semiconductor", "Technology", 0.03],
      ["ASML", "ASML Holding", "Technology", 0.012],
    ],
  ),
  demoFund(
    "SCHD",
    {
      "Consumer Defensive": 0.19,
      Energy: 0.19,
      Healthcare: 0.16,
      Industrials: 0.12,
      "Financial Services": 0.09,
      Technology: 0.09,
      "Communication Services": 0.05,
      "Consumer Cyclical": 0.08,
      "Basic Materials": 0.03,
    },
    { "North America": 1 },
    { large: 0.82, mid: 0.18, small: 0 },
    [
      ["CVX", "Chevron Corp.", "Energy", 0.042],
      ["PEP", "PepsiCo Inc.", "Consumer Defensive", 0.041],
    ],
  ),
  demoFund("VNQ", { "Real Estate": 0.99 }, { "North America": 1 }, { large: 0.35, mid: 0.45, small: 0.2 }, [
    ["PLD", "Prologis Inc.", "Real Estate", 0.07],
  ]),
  demoFund(
    "QQQ",
    {
      Technology: 0.52,
      "Communication Services": 0.16,
      "Consumer Cyclical": 0.14,
      Healthcare: 0.06,
      "Consumer Defensive": 0.06,
      Industrials: 0.04,
      Utilities: 0.02,
    },
    { "North America": 0.97, Europe: 0.03 },
    { large: 0.95, mid: 0.05, small: 0 },
    [
      ["NVDA", "NVIDIA Corp.", "Technology", 0.09],
      ["MSFT", "Microsoft Corp.", "Technology", 0.08],
      ["AAPL", "Apple Inc.", "Technology", 0.075],
      ["AMZN", "Amazon.com Inc.", "Consumer Cyclical", 0.055],
    ],
  ),
];

const DEMO_PROFILES: ProfileLite[] = [
  { symbol: "AAPL", name: "Apple Inc.", sector: "Technology", region: "North America", market_cap: 3.6e12 },
  { symbol: "MSFT", name: "Microsoft Corp.", sector: "Technology", region: "North America", market_cap: 3.5e12 },
  { symbol: "NVDA", name: "NVIDIA Corp.", sector: "Technology", region: "North America", market_cap: 4.2e12 },
];

/** Made-up styles for the demo holdings. */
const DEMO_STYLES: Record<string, StockStyle> = {
  NVDA: { size: "large", style: "growth" },
  MSFT: { size: "large", style: "growth" },
  AMZN: { size: "large", style: "growth" },
  AAPL: { size: "large", style: "blend" },
  CVX: { size: "large", style: "value" },
  PEP: { size: "large", style: "value" },
  PLD: { size: "mid", style: "blend" },
};

export const demoLookThrough: LookThrough = buildLookThrough(
  demoHoldingRows
    .filter((r) => ["VTI", "VXUS", "AAPL", "MSFT", "SCHD", "VNQ", "NVDA", "QQQ"].includes(r.symbol))
    .map((r) => ({ symbol: r.symbol, kind: r.kind === "stock" ? ("stock" as const) : ("etf" as const), value: r.marketValue ?? 0 })),
  new Map(DEMO_FUNDS.filter((f) => f.symbol !== "SPY").map((f) => [f.symbol, f])),
  new Map(DEMO_PROFILES.map((p) => [p.symbol, p])),
  DEMO_FUNDS[0],
  (symbol) => DEMO_STYLES[symbol] ?? { size: null, style: null },
);

// ---------------------------------------------------------------------------
// Dividends

const DIVIDENDS: Record<string, { annual: number; frequency: Frequency; received: number }> = {
  VTI: { annual: 3.78, frequency: "Quarterly", received: 1_498.2 },
  VXUS: { annual: 2.14, frequency: "Quarterly", received: 1_312.0 },
  AAPL: { annual: 1.04, frequency: "Quarterly", received: 86.7 },
  MSFT: { annual: 3.32, frequency: "Quarterly", received: 129.6 },
  SCHD: { annual: 1.03, frequency: "Quarterly", received: 1_160.15 },
  BND: { annual: 2.71, frequency: "Monthly", received: 1_118.4 },
  VNQ: { annual: 3.86, frequency: "Quarterly", received: 432.25 },
  NVDA: { annual: 0.04, frequency: "Quarterly", received: 6.4 },
  QQQ: { annual: 3.18, frequency: "Quarterly", received: 138.15 },
};

export const demoDividendRows: DividendRow[] = demoHoldingRows
  .filter((r) => DIVIDENDS[r.symbol])
  .map((r) => {
    const d = DIVIDENDS[r.symbol];
    const income = d.annual * r.units;
    return {
      ...r,
      annualPerShare: d.annual,
      frequency: d.frequency,
      yield: d.annual / (r.price ?? 1),
      yieldOnCost: r.costBasis ? income / r.costBasis : null,
      estAnnualIncome: income,
      received12m: d.received,
    };
  })
  .sort((a, b) => (b.estAnnualIncome ?? 0) - (a.estAnnualIncome ?? 0));

export const demoYearTotals: YearTotals = {
  lastYear: { year: 2025, received: 5_244.31 },
  thisYear: { year: 2026, received: 5_486.12, projectedRest: 702.4 },
  nextYear: { year: 2027, projected: 6_318.9 },
};

// ---------------------------------------------------------------------------
// Cash flows

const flow = (
  id: string,
  account: string,
  flow_date: string,
  amount: number | null,
  kind: Tables<"cash_flows">["kind"],
  status: Tables<"cash_flows">["status"],
  description: string,
): Tables<"cash_flows"> => ({
  id,
  account_id: account,
  flow_date,
  amount,
  kind,
  status,
  description,
  external_txn_id: id,
  raw: null,
  created_at: `${flow_date}T00:00:00Z`,
});

export const demoAccountNames = new Map(ACCOUNTS.map((a) => [a.id, a.name]));

export const demoFlowsNeedingReview: Tables<"cash_flows">[] = [
  flow("f1", "acct-roth", "2026-11-14", 7_000, "deposit", "needs_review", "CONTRIBUTION 2026"),
  flow("f2", "acct-brokerage", "2026-10-30", null, "securities_in", "needs_review", "JOURNALED SHARES VTI"),
];

export const demoRecentFlows: Tables<"cash_flows">[] = [
  flow("f3", "acct-brokerage", "2026-11-03", 2_500, "deposit", "auto", "Electronic funds transfer received"),
  flow("f4", "acct-trading", "2026-10-21", -4_000, "withdrawal", "auto", "Transfer to bank"),
  flow("f5", "acct-brokerage", "2026-10-01", 2_500, "deposit", "auto", "Electronic funds transfer received"),
];

// ---------------------------------------------------------------------------
// Performance and risk (made-up prices and rates)

export const demoPerformance: Performance = buildPerformance({
  points: demoChartPoints().map((p) => ({ ...p, flow: 0, lateFlow: 0, skip: false, incomplete: false })),
  prices: { SPY: demoPrices(11, 0.1531, 0.016), QQQ: demoPrices(23, 0.1802, 0.021), AGG: demoPrices(37, 0.0312, 0.005) },
  rates: [{ date: YTD_BASE, annualRate: 0.038 }],
  period: "ytd",
  benchmarkId: "SPY",
  today: DEMO_TODAY,
});

/** Holding rows with their asset class and sector, for the holdings screenshot. */
export const demoClassedHoldingRows = demoHoldingRows.map((r) => {
  const funds = new Map(DEMO_FUNDS.filter((f) => f.usable).map((f) => [f.symbol, f.sector_weights]));
  const profiles = new Map(DEMO_PROFILES.map((p) => [p.symbol, p.sector]));
  const position = { symbol: r.symbol, kind: r.kind, underlying_symbol: r.option?.underlying ?? null };
  const cls = rowClass(
    position,
    { shared: DEMO_CLASSES, user: () => undefined },
    { stockSector: (s) => profiles.get(s), fundSectors: (s) => funds.get(s), isStock: (s) => profiles.has(s) && !funds.has(s) },
  );
  return { ...r, cls };
});
