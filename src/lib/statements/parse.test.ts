import { describe, expect, it } from "vitest";

import { findAccountTail, findEndingValue, findPeriodEnd, matchAccount, parseStatementText } from "./parse";

describe("findPeriodEnd", () => {
  it.each([
    ["Statement Period November 1-30, 2026", "2026-11-30"],
    ["Statement Period: October 1, 2026 - October 31, 2026", "2026-10-31"],
    ["STATEMENT FOR THE PERIOD Sep 1 – Sep 30, 2026", "2026-09-30"],
    ["Period 02/01/2026 to 02/28/2026", "2026-02-28"],
    ["Period 12/01/25 - 12/31/25", "2025-12-31"],
    ["Account value as of January 31, 2026", "2026-01-31"],
  ])("%s", (text, date) => expect(findPeriodEnd(text)).toBe(date));

  it("rejects impossible dates", () => expect(findPeriodEnd("February 1-30, 2026")).toBeNull());
});

describe("findEndingValue", () => {
  it("takes the most specific label", () => {
    expect(findEndingValue("Beginning Account Value $174,624.59 Total Value $12.00 Ending Account Value $186,002.10")).toBe(186_002.1);
  });
  it("reads across line breaks and labels with columns", () => {
    expect(findEndingValue("Ending\nValue\n $ 319,618.49  $ 174,624.59")).toBe(319_618.49);
  });
  it("reads negatives in parentheses", () => expect(findEndingValue("Ending Balance ($1,200.00)")).toBe(-1200));
  it("null when no label", () => expect(findEndingValue("Hello $5.00")).toBeNull());
});

describe("account", () => {
  it("finds the tail of a masked number", () => expect(findAccountTail("Account Number: XXXX-1927")).toBe("927"));
  it("matches one account by name digits", () => {
    const accounts = [{ id: "a", name: "Rollover IRA ...927" }, { id: "b", name: "Roth" }];
    expect(matchAccount(accounts, "927")?.id).toBe("a");
    expect(matchAccount(accounts, "111")).toBeNull();
  });
});

it("parseStatementText", () => {
  expect(parseStatementText("Schwab One Account Number 1234-5927 Statement Period November 1-30, 2026 Ending Value $319,618.49")).toEqual({
    date: "2026-11-30", value: 319_618.49, accountTail: "927",
  });
});
