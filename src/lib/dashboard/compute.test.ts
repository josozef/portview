import { describe, expect, it } from "vitest";

import type { DailyPoint } from "@/lib/performance/series";

import { chartPoints, periodReturns, sliceFrom, ytdStart } from "./compute";

const pt = (date: string, value: number, flow = 0, extra: Partial<DailyPoint> = {}): DailyPoint => ({
  date, value, flow, lateFlow: 0, skip: false, estimated: false, incomplete: false, ...extra,
});

const series = [
  pt("2025-12-30", 90),
  pt("2025-12-31", 100, 0, { estimated: true }),
  pt("2026-01-02", 110),
  pt("2026-06-01", 220, 100),
];

describe("dashboard compute", () => {
  it("YTD starts at the last point on or before Dec 31 of the prior year", () => {
    expect(ytdStart("2026-11-29")).toBe("2025-12-31");
    expect(sliceFrom(series, "2025-12-31")[0].date).toBe("2025-12-31");
    expect(sliceFrom(series, "2026-01-01")[0].date).toBe("2025-12-31");
    expect(sliceFrom(series, "2020-01-01")[0].date).toBe("2025-12-30");
  });

  it("returns YTD, since start and the change since the previous point", () => {
    const r = periodReturns(series, "2026-11-29");
    expect(r.ytd?.start).toBe("2025-12-31");
    expect(r.ytd?.end).toBe("2026-06-01");
    // 100 → 110 (+10%), then 110 → 220 with +100 flow mid-day: 10 / 160.
    expect(r.ytd?.twr).toBeCloseTo(1.1 * (1 + 10 / 160) - 1);
    expect(r.ytd?.estimated).toBe(true);
    expect(r.sinceStart?.start).toBe("2025-12-30");
    expect(r.latest).toEqual({ date: "2026-06-01", value: 220, change: 10, changePct: 10 / 160 });
  });

  it("chart ranges", () => {
    expect(chartPoints(series, "ytd", "2026-11-29").map((p) => p.date)).toEqual(["2025-12-31", "2026-01-02", "2026-06-01"]);
    expect(chartPoints(series, "all", "2026-11-29")).toHaveLength(4);
    expect(chartPoints(series, "1y", "2026-11-29")[0].date).toBe("2025-12-30");
  });

  it("handles an empty series", () => {
    const r = periodReturns([], "2026-11-29");
    expect(r.latest).toBeNull();
    expect(r.ytd).toBeNull();
  });
});
