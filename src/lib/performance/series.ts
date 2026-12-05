import type { AccountSource, FlowKind, FlowStatus } from "@/types/database";

export type SeriesInput = {
  accounts: { id: string; source: AccountSource; includeInTotals: boolean }[];
  snapshots: { accountId: string; date: string; totalValue: number; isEstimated: boolean; isRebaseline: boolean }[];
  flows: { accountId: string; date: string; amount: number | null; kind: FlowKind; status: FlowStatus; externalTxnId: string }[];
  start: string;
  end: string;
};

export type DailyPoint = {
  date: string;
  value: number;
  /** Counted external flows landing on this point (non-trading days roll forward). */
  flow: number;
  /** Part of `flow` that arrived at end of day (newly tracked accounts); not weighted. */
  lateFlow: number;
  /** No return for this point. The series never sets it now: a re-baseline from estimated history
   * to live data is a `lateFlow` of that account's jump, so the other accounts' returns still count. */
  skip: boolean;
  estimated: boolean;
  /** A flow with no amount lands here; returns over ranges including it are unreliable. */
  incomplete: boolean;
};

const STALE_MANUAL_DAYS = 7;
const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
const pairKey = (id: string) => id.replace(/^mirror:/, "");

type Snap = SeriesInput["snapshots"][number];

/**
 * Portfolio-level daily series for the included accounts (spec §6.6–6.7).
 * Points are the dates where an included synced account has a snapshot
 * (manual-only portfolios use manual dates), starting from the last such date
 * on or before `start`.
 */
export function buildDailySeries(input: SeriesInput): DailyPoint[] {
  const included = input.accounts.filter((a) => a.includeInTotals);
  const includedIds = new Set(included.map((a) => a.id));
  const manualIds = new Set(included.filter((a) => a.source === "manual").map((a) => a.id));

  const snapsByAccount = new Map<string, Snap[]>();
  for (const s of input.snapshots) {
    if (!includedIds.has(s.accountId) || s.date > input.end) continue;
    const list = snapsByAccount.get(s.accountId) ?? [];
    list.push(s);
    snapsByAccount.set(s.accountId, list);
  }
  for (const [id, list] of snapsByAccount) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    snapsByAccount.set(id, withoutReplacedEstimates(list));
  }

  // Trading days.
  const hasSynced = included.some((a) => !manualIds.has(a.id) && snapsByAccount.has(a.id));
  const allDates = [...new Set(
    [...snapsByAccount.entries()].filter(([id]) => !hasSynced || !manualIds.has(id)).flatMap(([, list]) => list.map((s) => s.date)),
  )].sort();
  const base = [...allDates].reverse().find((d) => d <= input.start) ?? allDates.find((d) => d >= input.start);
  if (!base) return [];
  const dates = allDates.filter((d) => d >= base);

  // Counted flows (ignored excluded), with internal pairs between included accounts cancelled at portfolio level.
  const counted = input.flows.filter((f) => includedIds.has(f.accountId) && f.status !== "ignored");
  const firstSnapDate = new Map([...snapsByAccount.entries()].map(([id, list]) => [id, list[0].date]));
  // A side dated on or before its account's first value is already inside that value, so it
  // cannot pair: the other side then counts as an external flow.
  const insideFirstValue = (f: SeriesInput["flows"][number]) => {
    const first = firstSnapDate.get(f.accountId);
    return first === undefined || f.date <= first;
  };
  const internalGroups = new Map<string, Set<string>>();
  for (const f of counted) {
    if (f.kind !== "internal" || insideFirstValue(f)) continue;
    const accounts = internalGroups.get(pairKey(f.externalTxnId)) ?? new Set<string>();
    accounts.add(f.accountId);
    internalGroups.set(pairKey(f.externalTxnId), accounts);
  }
  const cancels = (f: SeriesInput["flows"][number]) => f.kind === "internal" && (internalGroups.get(pairKey(f.externalTxnId))?.size ?? 0) >= 2;

  const points: DailyPoint[] = [];
  const prevAccountValue = new Map<string, number>();
  let prevDate: string | null = null;
  for (const date of dates) {
    let value = 0;
    let lateFlow = 0;
    const skip = false;
    let estimated = false;

    for (const account of included) {
      const list = snapsByAccount.get(account.id);
      if (!list) continue;
      const latest = [...list].reverse().find((s) => s.date <= date);
      if (!latest) continue;
      let accountValue = latest.totalValue;
      if (manualIds.has(account.id)) {
        // Manual accounts: last entered value plus counted flows since then.
        accountValue += counted
          .filter((f) => f.accountId === account.id && f.amount !== null && f.date > latest.date && f.date <= date)
          .reduce((sum, f) => sum + (f.amount as number), 0);
        if (daysBetween(latest.date, date) > STALE_MANUAL_DAYS) estimated = true;
      }
      value += accountValue;
      if (latest.isEstimated) estimated = true;
      // Estimated history to live data: the jump between them is the estimate's error, not a
      // return, so it counts as an end-of-day adjustment for this account alone. After an
      // entered value the jump is a real return (the estimates were dropped).
      const before = prevAccountValue.get(account.id);
      if (latest.date === date && latest.isRebaseline && before !== undefined && list[list.indexOf(latest) - 1]?.isEstimated) {
        lateFlow += accountValue - before;
      }
      prevAccountValue.set(account.id, accountValue);
      // An account first tracked after the base counts as money arriving at end of day.
      const first = firstSnapDate.get(account.id)!;
      if (prevDate !== null && first > prevDate && first <= date) lateFlow += accountValue;
    }

    let flow = lateFlow;
    let incomplete = false;
    if (prevDate !== null) {
      for (const f of counted) {
        if (f.date <= prevDate || f.date > date) continue;
        if (insideFirstValue(f)) continue;
        if (f.amount === null) {
          incomplete = true;
          continue;
        }
        if (cancels(f)) continue;
        flow += f.amount;
      }
    }

    points.push({ date, value, flow: prevDate === null ? 0 : flow, lateFlow: prevDate === null ? 0 : lateFlow, skip, estimated, incomplete });
    prevDate = date;
  }
  return points;
}

/**
 * Estimated history (the broker's reconstruction before the first real value) is only a
 * fallback: once the user has entered a real value dated inside it, every estimate for
 * that account is dropped, since one wrong estimate mixed with real values makes up a return.
 */
function withoutReplacedEstimates(list: Snap[]): Snap[] {
  const estimates = list.filter((s) => s.isEstimated);
  if (!estimates.length) return list;
  const lastEstimate = estimates[estimates.length - 1].date;
  const entered = list.some((s) => !s.isEstimated && s.date < lastEstimate);
  return entered ? list.filter((s) => !s.isEstimated) : list;
}
