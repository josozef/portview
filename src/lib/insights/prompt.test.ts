import { describe, expect, it } from "vitest";

import { systemPrompt } from "./prompt";

describe("systemPrompt", () => {
  it("Final#5: says sector, region and style weights are shares of equities", () => {
    expect(systemPrompt("k")).toMatch(/sectors, regions and style are shares of the equity holdings/i);
  });
  it("RF2: says what null risk stats mean", () => {
    expect(systemPrompt("k")).toMatch(/stats.*null/i);
  });
});
