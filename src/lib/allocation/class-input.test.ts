import { describe, expect, it } from "vitest";

import { CLASS_CHOICES, choiceValue, parseClassChoice } from "./class-input";

describe("parseClassChoice", () => {
  it("parses a class with a sub-class", () => {
    expect(parseClassChoice("commodities:energy")).toEqual({ ok: true, value: { asset_class: "commodities", sub_class: "energy" } });
  });
  it("parses a class on its own", () => {
    expect(parseClassChoice("equities")).toEqual({ ok: true, value: { asset_class: "equities", sub_class: null } });
  });
  it("treats blank as clearing the choice", () => {
    expect(parseClassChoice("")).toEqual({ ok: true, value: null });
  });
  it("rejects a sub-class under the wrong class", () => {
    expect(parseClassChoice("bonds:crypto").ok).toBe(false);
  });
  it("rejects unknown values", () => {
    expect(parseClassChoice("nope").ok).toBe(false);
  });
});

describe("CLASS_CHOICES", () => {
  it("round-trips every choice", () => {
    for (const c of CLASS_CHOICES) {
      const parsed = parseClassChoice(c.value);
      expect(parsed.ok && parsed.value && choiceValue(parsed.value.asset_class, parsed.value.sub_class)).toBe(c.value);
    }
  });
  it("offers each sub-class rather than its bare class", () => {
    const values = CLASS_CHOICES.map((c) => c.value);
    expect(values).toContain("commodities:precious_metals");
    expect(values).toContain("currencies:crypto");
    expect(values).not.toContain("commodities");
  });
});
