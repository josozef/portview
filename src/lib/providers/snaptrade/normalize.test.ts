import { describe, expect, it } from "vitest";

import positions from "./__fixtures__/positions.json";
import transactions from "./__fixtures__/transactions.json";
import { toAccountType, toPosition, toTransaction } from "./normalize";

describe("toPosition", () => {
  it("maps an option with multiplier, type, strike and expiration", () => {
    expect(toPosition(positions[0])).toMatchObject({
      symbol: "QQQ   261218C00700000",
      kind: "option",
      units: 5,
      price: 2.3631,
      multiplier: 100,
      costBasisPerUnit: 1.8651,
      optionType: "call",
      strike: 700,
      expirationDate: "2026-12-18",
      underlyingSymbol: "QQQ",
    });
  });

  it("keeps short units negative", () => {
    expect(toPosition(positions[1])).toMatchObject({ units: -2, optionType: "put" });
  });

  it("maps adr to stock and mutualfund to mutual_fund with multiplier 1", () => {
    expect(toPosition(positions[2])).toMatchObject({ kind: "stock", multiplier: 1, description: "Taiwan Semiconductor ADR" });
    expect(toPosition(positions[4])).toMatchObject({ kind: "mutual_fund", costBasisPerUnit: null });
  });

  it("flags cash equivalents regardless of instrument kind", () => {
    expect(toPosition(positions[3]).kind).toBe("cash_equivalent");
  });
});

describe("toAccountType", () => {
  it.each([
    ["IRRL", "ira"],
    ["IRA", "ira"],
    ["SEP IRA", "ira"],
    ["ROTH", "roth"],
    ["Roth IRA", "roth"],
    ["HSA", "hsa"],
    ["investmentAccount", "brokerage"],
    ["INDIVIDUAL", "brokerage"],
    ["margin", "brokerage"],
    ["529", "other"],
  ])("%s → %s", (raw, expected) => {
    expect(toAccountType(raw)).toBe(expected);
  });
});

describe("toTransaction", () => {
  it("reads an option trade's type and underlying", () => {
    const t = toTransaction({
      transaction_id: "o1", type: "BUY", date: "2026-11-20T00:00:00Z", units: "2", price: "1.5", amount: "-300",
      instrument: { kind: "option", symbol: "KRE  270115P00050000", option_type: "PUT", underlying: { symbol: "KRE" } },
    });
    expect(t).toMatchObject({ type: "BUY", instrumentKind: "option", optionType: "put", underlyingSymbol: "KRE", units: 2 });
  });

  it("parses amounts, units, date and instrument", () => {
    expect(toTransaction(transactions[1])).toMatchObject({
      externalId: "t-jrnl",
      type: "JRNLSEC",
      date: "2026-06-18",
      amount: 0,
      units: -10,
      price: 0,
      symbol: "SPCX",
      instrumentKind: "stock",
    });
  });

  it("handles a cash-only transaction", () => {
    expect(toTransaction(transactions[2])).toMatchObject({ amount: 5000, units: null, symbol: null, instrumentKind: null });
  });
});
