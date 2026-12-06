import { describe, expect, it } from "vitest";

import { linkReturns } from "./returns";
import { buildDailySeries, type SeriesInput } from "./series";

type Snap = SeriesInput["snapshots"][number];
type Flow = SeriesInput["flows"][number];
const snap = (accountId: string, date: string, totalValue: number, extra: Partial<Snap> = {}): Snap => ({
  accountId, date, totalValue, isEstimated: false, isRebaseline: false, ...extra,
});
const flow = (accountId: string, date: string, amount: number | null, extra: Partial<Flow> = {}): Flow => ({
  accountId, date, amount, kind: "deposit", status: "auto", externalTxnId: `${accountId}-${date}`, ...extra,
});
const brokerage = { id: "b", source: "snaptrade" as const, includeInTotals: true };
const futures = { id: "f", source: "manual" as const, includeInTotals: true };

describe("buildDailySeries", () => {
  it("rolls a weekend deposit to Monday's point", () => {
    const points = buildDailySeries({
      accounts: [brokerage],
      snapshots: [snap("b", "2026-11-27", 100), snap("b", "2026-11-30", 160)],
      flows: [flow("b", "2026-11-28", 50)],
      start: "2026-11-27",
      end: "2026-11-30",
    });
    expect(points.map((p) => [p.date, p.value, p.flow])).toEqual([
      ["2026-11-27", 100, 0],
      ["2026-11-30", 160, 50],
    ]);
  });

  it("uses the last snapshot on or before start as the base", () => {
    const points = buildDailySeries({
      accounts: [brokerage],
      snapshots: [snap("b", "2025-12-31", 100), snap("b", "2026-01-02", 101)],
      flows: [flow("b", "2025-12-31", 999)],
      start: "2026-01-01",
      end: "2026-01-02",
    });
    expect(points.map((p) => [p.date, p.flow])).toEqual([
      ["2025-12-31", 0],
      ["2026-01-02", 0],
    ]);
  });

  it("rebaseline day contributes no return", () => {
    const points = buildDailySeries({
      accounts: [brokerage],
      snapshots: [snap("b", "d1", 100, { isEstimated: true }), snap("b", "d2", 103, { isRebaseline: true }), snap("b", "d3", 103)],
      flows: [],
      start: "d1",
      end: "d3",
    });
    expect(points[1]).toMatchObject({ skip: false, flow: 3, lateFlow: 3 });
    expect(linkReturns(points).twr).toBe(0);
  });

  it("an entered value replaces the estimated history and its return counts", () => {
    // The broker's estimated history is wrong; the user typed the real year-end value.
    const points = buildDailySeries({
      accounts: [brokerage],
      snapshots: [
        snap("b", "2025-12-31", 174_624.59),
        snap("b", "2026-01-02", 395_000, { isEstimated: true }),
        snap("b", "2026-11-26", 283_000, { isEstimated: true }),
        snap("b", "2026-11-27", 293_790.55, { isRebaseline: true }),
        snap("b", "2026-11-30", 319_618.49),
      ],
      flows: [],
      start: "2025-12-31",
      end: "2026-11-30",
    });
    expect(points.map((p) => [p.date, p.value, p.skip, p.estimated])).toEqual([
      ["2025-12-31", 174_624.59, false, false],
      ["2026-11-27", 293_790.55, false, false],
      ["2026-11-30", 319_618.49, false, false],
    ]);
    expect(linkReturns(points).twr).toBeCloseTo(319_618.49 / 174_624.59 - 1, 12);
  });

  it("estimated history stays when no earlier value was entered", () => {
    const points = buildDailySeries({
      accounts: [brokerage],
      snapshots: [snap("b", "d1", 100, { isEstimated: true }), snap("b", "d2", 101, { isEstimated: true }), snap("b", "d3", 120, { isRebaseline: true })],
      flows: [],
      start: "d1",
      end: "d3",
    });
    expect(points.map((p) => [p.value, p.lateFlow])).toEqual([[100, 0], [101, 0], [120, 19]]);
  });

  it("one account's re-baseline doesn't drop another account's return that day", () => {
    // "s" moves from estimates to live data on d3 (its jump is not a return); "b" has an entered
    // year-end value and its live value on d3 is a real gain.
    const safe = { id: "s", source: "snaptrade" as const, includeInTotals: true };
    const points = buildDailySeries({
      accounts: [safe, brokerage],
      snapshots: [
        snap("s", "d1", 1000, { isEstimated: true }),
        snap("s", "d2", 1100, { isEstimated: true }),
        snap("s", "d3", 1150, { isRebaseline: true }),
        snap("b", "d0", 100),
        snap("b", "d2", 300, { isEstimated: true }),
        snap("b", "d3", 180, { isRebaseline: true }),
      ],
      flows: [],
      start: "d1",
      end: "d3",
    });
    // d2: s +100 on 1100 base. d3: s's +50 jump is an adjustment; b's +80 is a gain.
    expect(points.map((p) => [p.date, p.value, p.flow])).toEqual([
      ["d1", 1100, 0],
      ["d2", 1200, 0],
      ["d3", 1330, 50],
    ]);
    expect(linkReturns(points).twr).toBeCloseTo((1200 / 1100) * (1 + 80 / 1200) - 1, 12);
  });

  it("paired internal flows cancel", () => {
    const points = buildDailySeries({
      accounts: [brokerage, futures],
      snapshots: [snap("b", "d1", 50_000), snap("f", "d1", 10_000), snap("b", "d2", 47_000)],
      flows: [
        flow("b", "d2", -3000, { kind: "internal", externalTxnId: "t9" }),
        flow("f", "d2", 3000, { kind: "internal", externalTxnId: "mirror:t9" }),
      ],
      start: "d1",
      end: "d2",
    });
    expect(points[1]).toMatchObject({ value: 60_000, flow: 0 });
    expect(linkReturns(points).twr).toBe(0);
  });

  it("unpaired internal flow counts as external", () => {
    const points = buildDailySeries({
      accounts: [brokerage, { ...futures, includeInTotals: false }],
      snapshots: [snap("b", "d1", 50_000), snap("f", "d1", 10_000), snap("b", "d2", 47_000)],
      flows: [
        flow("b", "d2", -3000, { kind: "internal", externalTxnId: "t9" }),
        flow("f", "d2", 3000, { kind: "internal", externalTxnId: "mirror:t9" }),
      ],
      start: "d1",
      end: "d2",
    });
    expect(points[1]).toMatchObject({ value: 47_000, flow: -3000 });
    expect(linkReturns(points).twr).toBeCloseTo(0, 12);
  });

  it("a sweep before the mirror account's first value counts as a withdrawal", () => {
    // Futures account created later: its first value already contains the old sweeps,
    // so the brokerage side of a sweep before then is money leaving the tracked portfolio.
    const points = buildDailySeries({
      accounts: [brokerage, futures],
      snapshots: [snap("b", "d1", 50_000), snap("b", "d2", 47_000), snap("b", "d3", 47_000), snap("f", "d3", 3000)],
      flows: [
        flow("b", "d2", -3000, { kind: "internal", externalTxnId: "t9" }),
        flow("f", "d2", 3000, { kind: "internal", externalTxnId: "mirror:t9" }),
      ],
      start: "d1",
      end: "d3",
    });
    expect(points[1]).toMatchObject({ value: 47_000, flow: -3000 });
    expect(points[2]).toMatchObject({ value: 50_000, flow: 3000, lateFlow: 3000 });
    expect(linkReturns(points).twr).toBeCloseTo(0, 12);
  });

  it("manual account carries value plus flows", () => {
    const points = buildDailySeries({
      accounts: [brokerage, futures],
      snapshots: [snap("b", "d1", 50_000), snap("f", "d1", 10_000), snap("b", "d2", 50_000), snap("b", "d3", 47_000)],
      flows: [
        flow("b", "d3", -3000, { kind: "internal", externalTxnId: "t9" }),
        flow("f", "d3", 3000, { kind: "internal", externalTxnId: "mirror:t9" }),
      ],
      start: "d1",
      end: "d3",
    });
    expect(points.map((p) => p.value)).toEqual([60_000, 60_000, 60_000]);
    expect(linkReturns(points).twr).toBe(0);
  });

  it("a new manual value lands the market move on that day", () => {
    const points = buildDailySeries({
      accounts: [brokerage, futures],
      snapshots: [snap("b", "d1", 50_000), snap("f", "d1", 10_000), snap("b", "d2", 50_000), snap("f", "d2", 11_000)],
      flows: [],
      start: "d1",
      end: "d2",
    });
    expect(points[1].value).toBe(61_000);
  });

  it("ignored flows are excluded and needs_review flows count", () => {
    const points = buildDailySeries({
      accounts: [brokerage],
      snapshots: [snap("b", "d1", 100), snap("b", "d2", 200)],
      flows: [flow("b", "d2", 50, { status: "ignored", externalTxnId: "x" }), flow("b", "d2", 80, { status: "needs_review", externalTxnId: "y" })],
      start: "d1",
      end: "d2",
    });
    expect(points[1].flow).toBe(80);
  });

  it("null-amount flow marks incomplete", () => {
    const points = buildDailySeries({
      accounts: [brokerage],
      snapshots: [snap("b", "d1", 100), snap("b", "d2", 200), snap("b", "d3", 200)],
      flows: [flow("b", "d2", null, { kind: "securities_in", status: "needs_review" })],
      start: "d1",
      end: "d3",
    });
    expect(points.map((p) => p.incomplete)).toEqual([false, true, false]);
    expect(linkReturns(points).incomplete).toBe(true);
    expect(linkReturns(points.slice(2)).incomplete).toBe(false);
  });

  it("an account that appears mid-period counts as money in", () => {
    const other = { id: "o", source: "snaptrade" as const, includeInTotals: true };
    const points = buildDailySeries({
      accounts: [brokerage, other],
      snapshots: [snap("b", "d1", 100), snap("b", "d2", 110), snap("o", "d2", 1000), snap("o", "d3", 1000), snap("b", "d3", 110)],
      flows: [flow("o", "d2", 1000)], // the funding deposit is inside its first value
      start: "d1",
      end: "d3",
    });
    expect(points[1]).toMatchObject({ value: 1110, flow: 1000, lateFlow: 1000 });
    expect(linkReturns(points).twr).toBeCloseTo(0.1, 12);
  });

  it("marks points using estimated data or stale manual values", () => {
    const points = buildDailySeries({
      accounts: [brokerage, futures],
      snapshots: [
        snap("b", "2026-11-02", 100, { isEstimated: true }),
        snap("f", "2026-11-02", 10),
        snap("b", "2026-11-03", 100),
        snap("b", "2026-11-12", 100),
      ],
      flows: [],
      start: "2026-11-02",
      end: "2026-11-12",
    });
    expect(points.map((p) => p.estimated)).toEqual([true, false, true]);
  });
});
