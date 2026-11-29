import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => null }));

import { addDays } from "@/lib/dates";

import { loadLatestSnapshots } from "./queries";

type Row = { account_id: string; as_of_date: string; total_value: number };

/** Tiny in-memory imitation of the supabase-js select builder (eq / in / order / limit). */
function fakeSupabase(rows: Row[]) {
  return {
    from() {
      let result = [...rows];
      const builder = {
        select: () => builder,
        eq: (col: keyof Row, v: string) => ((result = result.filter((r) => r[col] === v)), builder),
        in: (col: keyof Row, vs: string[]) => ((result = result.filter((r) => vs.includes(r[col] as string))), builder),
        order: (col: keyof Row, opts?: { ascending?: boolean }) => (
          (result = result.sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (opts?.ascending === false ? -1 : 1))), builder
        ),
        limit: (n: number) => ((result = result.slice(0, n)), builder),
        then: (resolve: (v: { data: Row[]; error: null }) => void) => resolve({ data: result, error: null }),
      };
      return builder;
    },
  };
}

describe("loadLatestSnapshots", () => {
  it("finds the latest value of an account that hasn't been updated for months", async () => {
    const rows: Row[] = Array.from({ length: 300 }, (_, i) => ({ account_id: "synced", as_of_date: addDays("2026-01-01", i), total_value: i }));
    rows.push({ account_id: "manual", as_of_date: "2026-03-02", total_value: 5000 });
    const latest = await loadLatestSnapshots(fakeSupabase(rows) as never, ["synced", "manual"]);
    expect(latest.get("manual")?.total_value).toBe(5000);
    expect(latest.get("synced")?.as_of_date).toBe(addDays("2026-01-01", 299));
  });
});
