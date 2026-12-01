import { describe, expect, it } from "vitest";

import { isWideRoute } from "./wide-routes";

describe("isWideRoute", () => {
  it("is wide on holdings and its subpaths", () => {
    expect(isWideRoute("/holdings")).toBe(true);
    expect(isWideRoute("/holdings/x")).toBe(true);
  });
  it("is not wide elsewhere", () => {
    expect(isWideRoute("/settings")).toBe(false);
    expect(isWideRoute("/holdingsfoo")).toBe(false);
    expect(isWideRoute("/dashboard")).toBe(false);
  });
});
