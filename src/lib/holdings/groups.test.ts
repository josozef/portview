import { describe, expect, it } from "vitest";

import { groupRows, parseGroupBy, parseView, sumOrNull, UNASSIGNED } from "./groups";

const accounts = [
  { id: "a1", display_name: "Fid 1", portfolio_id: "p-safe" },
  { id: "a2", display_name: "Fid 2", portfolio_id: "p-safe" },
  { id: "a3", display_name: "Schwab", portfolio_id: "p-risky" },
  { id: "a4", display_name: "Manual", portfolio_id: null },
];
const names = new Map([
  ["p-safe", "Safe"],
  ["p-risky", "Risky"],
]);
const row = (id: string, accountId: string, marketValue: number | null) => ({ id, accountId, marketValue });

describe("parseGroupBy", () => {
  it("defaults to account", () => expect(parseGroupBy(undefined)).toBe("account"));
  it("maps the legacy flat view to none", () => expect(parseGroupBy("flat")).toBe("none"));
  it("accepts portfolio", () => expect(parseGroupBy("portfolio")).toBe("portfolio"));
  it("falls back to account for junk", () => expect(parseGroupBy("junk")).toBe("account"));
});

describe("groupRows", () => {
  const rows = [row("r1", "a3", 500), row("r2", "a1", 100), row("r3", "a2", 300), row("r4", "a4", 10_000)];

  it("puts everything in one group, order preserved, for none", () => {
    const groups = groupRows(rows, accounts, "none", names);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: "all", label: "All holdings" });
    expect(groups[0].rows.map((r) => r.id)).toEqual(["r1", "r2", "r3", "r4"]);
  });

  it("groups by account, largest first", () => {
    const groups = groupRows(rows, accounts, "account", names);
    expect(groups.map((g) => g.label)).toEqual(["Manual", "Schwab", "Fid 2", "Fid 1"]);
    expect(groups[1]).toMatchObject({ key: "a3", accountIds: ["a3"] });
  });

  it("groups by portfolio with Unassigned last regardless of value", () => {
    const groups = groupRows(rows, accounts, "portfolio", names);
    expect(groups.map((g) => g.label)).toEqual(["Risky", "Safe", UNASSIGNED]);
    expect(groups.map((g) => g.key)).toEqual(["p-risky", "p-safe", UNASSIGNED]);
    expect(groups[1].accountIds).toEqual(["a1", "a2"]);
    expect(groups[1].rows.map((r) => r.id)).toEqual(["r2", "r3"]);
    expect(groups[2].accountIds).toEqual(["a4"]);
  });

  it("keeps an account with no rows as an empty account group", () => {
    const groups = groupRows([row("r1", "a1", 5)], accounts, "account", names);
    expect(groups.map((g) => g.key)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(groups.find((g) => g.key === "a3")!.rows).toEqual([]);
  });
});

describe("parseView", () => {
  it.each([undefined, "flat", "x", "detailed"])("treats %s as detailed", (v) => expect(parseView(v)).toBe("detailed"));
  it("accepts dividends", () => expect(parseView("dividends")).toBe("dividends"));
});

describe("sumOrNull", () => {
  it("sums present values", () => expect(sumOrNull([1, null, 2.5])).toBe(3.5));
  it("is null when every value is missing", () => expect(sumOrNull([null, null])).toBeNull());
  it("is null for no values", () => expect(sumOrNull([])).toBeNull());
});

describe("groupRows privacy mask", () => {
  it("masks account labels by account type, not portfolio labels", () => {
    const accounts = [{ id: "a", display_name: "Roth ...1234", portfolio_id: "p", account_type: "roth" }];
    expect(groupRows([], accounts, "account", new Map())[0]).toMatchObject({ label: "Roth ...1234", mask: "Roth IRA account" });
    expect(groupRows([], accounts, "portfolio", new Map([["p", "Safe"]]))[0].mask).toBeUndefined();
  });
});
