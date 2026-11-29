import { describe, expect, it } from "vitest";

import { isPublicPath } from "./paths";

describe("isPublicPath", () => {
  it("allows sign-in, auth callback and cron routes", () => {
    expect(isPublicPath("/sign-in")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/api/cron/sync")).toBe(true); // protected by CRON_SECRET instead
  });

  it("protects app routes", () => {
    expect(isPublicPath("/dashboard")).toBe(false);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/sign-inx")).toBe(false);
  });
});
