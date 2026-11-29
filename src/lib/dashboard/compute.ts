import { addDays } from "@/lib/dates";
import { dailyReturn, linkReturns, type LinkedReturn } from "@/lib/performance/returns";
import type { DailyPoint } from "@/lib/performance/series";

export type ChartRange = "ytd" | "1y" | "all";
export const CHART_RANGES: { id: ChartRange; label: string }[] = [
  { id: "ytd", label: "YTD" },
  { id: "1y", label: "1Y" },
  { id: "all", label: "All" },
];

export type PeriodReturn = LinkedReturn & { start: string; end: string };

export type DashboardReturns = {
  latest: { date: string; value: number; change: number; changePct: number | null } | null;
  ytd: PeriodReturn | null;
  sinceStart: PeriodReturn | null;
};

export function ytdStart(today: string): string {
  return `${Number(today.slice(0, 4)) - 1}-12-31`;
}

/** Points from the last one on or before `start` (or the first point if none is). */
export function sliceFrom(points: DailyPoint[], start: string): DailyPoint[] {
  const base = points.findLastIndex((p) => p.date <= start);
  return points.slice(Math.max(base, 0));
}

function period(points: DailyPoint[]): PeriodReturn | null {
  if (points.length < 2) return null;
  return { ...linkReturns(points), start: points[0].date, end: points[points.length - 1].date };
}

export function periodReturns(points: DailyPoint[], today: string): DashboardReturns {
  if (!points.length) return { latest: null, ytd: null, sinceStart: null };
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const latest = prev
    ? {
        date: last.date,
        value: last.value,
        change: last.value - prev.value - last.flow,
        changePct: last.skip ? null : dailyReturn(prev.value, last.value, last.flow, last.lateFlow),
      }
    : { date: last.date, value: last.value, change: 0, changePct: null };
  return { latest, ytd: period(sliceFrom(points, ytdStart(today))), sinceStart: period(points) };
}

export function chartPoints(points: DailyPoint[], range: ChartRange, today: string): DailyPoint[] {
  if (range === "all") return points;
  return sliceFrom(points, range === "ytd" ? ytdStart(today) : addDays(today, -365));
}
