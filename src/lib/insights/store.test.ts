import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { claimGeneration, failInsight, nextRefresh, type InsightDb } from "./store";

/** A chainable stand-in for the Supabase query builder: records calls, resolves to `result`. */
function fakeDb(results: { data: unknown; error: null }[]) {
  const calls: { method: string; args: unknown[] }[] = [];
  let i = 0;
  const builder: Record<string, unknown> = {};
  for (const m of ["from", "select", "insert", "upsert", "update", "eq", "or", "lt", "neq", "maybeSingle"]) {
    builder[m] = (...args: unknown[]) => {
      calls.push({ method: m, args });
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown) => resolve(results[Math.min(i++, results.length - 1)]);
  return { db: builder as unknown as InsightDb, calls };
}

describe("claimGeneration", () => {
  const now = new Date("2026-12-06T12:00:00Z");

  it("claims by inserting when there is no row yet", async () => {
    const { db } = fakeDb([{ data: [{ user_id: "u" }], error: null }]);
    expect(await claimGeneration(db, "u", "all", now)).toBe(true);
  });

  it("RF3: loses the race when the conditional update changes no row", async () => {
    const { db, calls } = fakeDb([
      { data: [], error: null },
      { data: [], error: null },
    ]);
    expect(await claimGeneration(db, "u", "all", now)).toBe(false);
    const or = calls.find((c) => c.method === "or");
    expect(String(or?.args[0])).toContain("status.neq.generating");
    expect(String(or?.args[0])).toContain("started_at.lt.2026-12-06T11:55:00.000Z");
  });
});

describe("failInsight", () => {
  it("keeps the previous content", async () => {
    const { db, calls } = fakeDb([{ data: null, error: null }]);
    await failInsight(db, "u", "all", "boom");
    const update = calls.find((c) => c.method === "update");
    expect(update?.args[0]).toMatchObject({ status: "failed", error: "boom" });
    expect(update?.args[0]).not.toHaveProperty("content");
  });
});

describe("nextRefresh", () => {
  it("allows three a day and resets the next day", () => {
    let row = { refresh_day: null as string | null, refresh_count: 0 };
    for (let n = 1; n <= 3; n++) {
      const r = nextRefresh(row, "2026-12-06");
      expect(r.allowed).toBe(true);
      row = { refresh_day: r.refresh_day, refresh_count: r.refresh_count };
    }
    expect(nextRefresh(row, "2026-12-06").allowed).toBe(false);
    expect(nextRefresh(row, "2026-12-07")).toEqual({ allowed: true, refresh_day: "2026-12-07", refresh_count: 1 });
  });
});
