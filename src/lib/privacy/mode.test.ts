import { describe, expect, it } from "vitest";

import { accountMask } from "./mode";

describe("accountMask", () => {
  it("names the account by its type", () => {
    expect(accountMask("roth")).toBe("Roth IRA account");
    expect(accountMask("hsa")).toBe("HSA account");
  });
  it("falls back to a plain label", () => {
    expect(accountMask(null)).toBe("Account");
    expect(accountMask("mystery")).toBe("Account");
  });
});
