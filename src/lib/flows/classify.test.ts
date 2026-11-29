import { describe, expect, it } from "vitest";

import type { ProviderTransaction } from "@/lib/providers/types";

import { classifyTransaction } from "./classify";

function txn(overrides: Partial<ProviderTransaction>): ProviderTransaction {
  return {
    externalId: "t1",
    date: "2026-03-02",
    type: "CONTRIBUTION",
    description: null,
    amount: null,
    units: null,
    price: null,
    symbol: null,
    instrumentKind: null,
    raw: {},
    ...overrides,
  };
}
const noPrice = () => null;

describe("classifyTransaction", () => {
  it("auto-classifies a cash deposit", () => {
    expect(classifyTransaction(txn({ amount: 5000, description: "ACH DEPOSIT" }), noPrice)).toEqual({
      kind: "deposit",
      amount: 5000,
      status: "auto",
      isFuturesSweep: false,
    });
  });

  it("flags a contribution that looks like a security for review", () => {
    expect(classifyTransaction(txn({ amount: 120, description: "FUBOTV INC" }), noPrice)?.status).toBe("needs_review");
  });

  it("flags a contribution carrying a security instrument for review", () => {
    const t = txn({ amount: 120, description: "ACH CONTRIB", symbol: "FUBO", instrumentKind: "stock" });
    expect(classifyTransaction(t, noPrice)?.status).toBe("needs_review");
  });

  it("classifies a withdrawal as negative", () => {
    expect(classifyTransaction(txn({ type: "WITHDRAWAL", amount: -2000, description: "ACH WITHDRAWAL" }), noPrice)).toEqual({
      kind: "withdrawal",
      amount: -2000,
      status: "auto",
      isFuturesSweep: false,
    });
    expect(classifyTransaction(txn({ type: "WITHDRAWAL", amount: 2000, description: "ACH" }), noPrice)?.amount).toBe(-2000);
  });

  it("values a securities journal in with the price lookup", () => {
    const t = txn({ type: "JRNLSEC", amount: 0, units: 10, price: null, symbol: "SPCX", instrumentKind: "stock" });
    expect(classifyTransaction(t, () => 150)).toEqual({ kind: "securities_in", amount: 1500, status: "auto", isFuturesSweep: false });
  });

  it("values a securities journal out as negative using the transaction price", () => {
    const t = txn({ type: "JRNLSEC", amount: 0, units: -10, price: 42, symbol: "SPCX", instrumentKind: "stock" });
    expect(classifyTransaction(t, () => 999)).toMatchObject({ kind: "securities_out", amount: -420 });
  });

  it("leaves an unpriceable securities journal for review with a null amount", () => {
    const t = txn({ type: "JRNLSEC", amount: 0, units: 10, price: 0, symbol: "SPCX", instrumentKind: "stock" });
    expect(classifyTransaction(t, noPrice)).toEqual({ kind: "securities_in", amount: null, status: "needs_review", isFuturesSweep: false });
  });

  it("treats futures sweeps as internal", () => {
    const t = txn({ type: "SWEEP_IN", amount: 3000, description: "Sweep from Futures", instrumentKind: "cash" });
    expect(classifyTransaction(t, noPrice)).toEqual({ kind: "internal", amount: 3000, status: "auto", isFuturesSweep: true });
    const out = txn({ type: "SWEEP_OUT", amount: 500, description: "Sweep to Futures", instrumentKind: "cash" });
    expect(classifyTransaction(out, noPrice)).toMatchObject({ kind: "internal", amount: -500, isFuturesSweep: true });
  });

  it("ignores other sweeps", () => {
    expect(classifyTransaction(txn({ type: "SWEEP_OUT", amount: -100, description: "Sweep to bank" }), noPrice)).toBeNull();
  });

  it.each(["BUY", "SELL", "SELL_TO_CLOSE", "BUY_TO_OPEN", "DIVIDEND", "REI", "INTEREST", "FEE", "SPLIT", "OPTIONEXPIRATION", "ADJUSTMENT"])(
    "%s is not a flow",
    (type) => {
      expect(classifyTransaction(txn({ type, amount: 10, symbol: "X", instrumentKind: "stock" }), noPrice)).toBeNull();
    },
  );

  it("sends an unknown cash movement to review", () => {
    expect(classifyTransaction(txn({ type: "MYSTERY", amount: -75, description: "Something" }), noPrice)).toEqual({
      kind: "withdrawal",
      amount: -75,
      status: "needs_review",
      isFuturesSweep: false,
    });
  });

  it("ignores an unknown type with no cash effect", () => {
    expect(classifyTransaction(txn({ type: "MYSTERY", amount: 0 }), noPrice)).toBeNull();
  });
});
