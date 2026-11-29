import type { DailyPoint } from "./series";

/**
 * One day's Modified Dietz return with flows weighted mid-day (spec §6.7):
 * (V − Vprev − F) / (Vprev + 0.5·F). `lateFlow` is the part of F that
 * arrived at the end of the day (e.g. a newly tracked account) and gets no weight.
 * Null when there was nothing invested at the start of the day or the
 * denominator is ≤ 0 (e.g. an account's first funding).
 */
export function dailyReturn(prevValue: number, value: number, flow: number, lateFlow = 0): number | null {
  const denominator = prevValue + 0.5 * (flow - lateFlow);
  if (prevValue <= 0 || denominator <= 0) return null;
  return (value - prevValue - flow) / denominator;
}

export type LinkedReturn = { twr: number; dollarGain: number; estimated: boolean; incomplete: boolean };

/** Chain-link daily returns over the points (the first point is the base). */
export function linkReturns(points: DailyPoint[]): LinkedReturn {
  if (points.length < 2) return { twr: 0, dollarGain: 0, estimated: points.some((p) => p.estimated), incomplete: false };
  let growth = 1;
  let flows = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    flows += p.flow;
    if (p.skip) continue;
    const r = dailyReturn(points[i - 1].value, p.value, p.flow, p.lateFlow);
    if (r !== null) growth *= 1 + r;
  }
  const first = points[0];
  const last = points[points.length - 1];
  return {
    twr: growth - 1,
    dollarGain: last.value - first.value - flows,
    estimated: points.some((p) => p.estimated),
    incomplete: points.slice(1).some((p) => p.incomplete),
  };
}

export function annualize(totalReturn: number, days: number): number {
  if (days <= 0) return 0;
  return Math.pow(1 + totalReturn, 365 / days) - 1;
}
