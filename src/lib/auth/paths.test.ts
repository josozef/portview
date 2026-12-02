import { describe, expect, it } from "vitest";

import { isPublicPath, routeFor, shouldCheckAllowlist } from "./paths";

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

describe("routeFor", () => {
  it("sends signed-out visitors of app routes to sign-in", () => {
    expect(routeFor({ pathname: "/dashboard", signedIn: false, allowed: null })).toEqual({ redirect: "/sign-in" });
    expect(routeFor({ pathname: "/sign-in", signedIn: false, allowed: null })).toBe("next");
  });

  it("signs out a session that is not on the allowlist, including when the check failed", () => {
    const out = { redirect: "/sign-in?error=invite-only", signOut: true };
    expect(routeFor({ pathname: "/dashboard", signedIn: true, allowed: false })).toEqual(out);
    expect(routeFor({ pathname: "/settings/linked", signedIn: true, allowed: null })).toEqual(out);
    expect(routeFor({ pathname: "/sign-in", signedIn: true, allowed: false })).toEqual(out);
  });

  it("lets the auth callback and cron through without the allowlist check", () => {
    expect(routeFor({ pathname: "/auth/callback", signedIn: true, allowed: null })).toBe("next");
    expect(routeFor({ pathname: "/api/cron/sync", signedIn: false, allowed: null })).toBe("next");
  });

  it("sends allowed users away from sign-in", () => {
    expect(routeFor({ pathname: "/sign-in", signedIn: true, allowed: true })).toEqual({ redirect: "/dashboard" });
    expect(routeFor({ pathname: "/dashboard", signedIn: true, allowed: true })).toBe("next");
  });
});

describe("shouldCheckAllowlist", () => {
  it("checks full page loads and server actions", () => {
    expect(shouldCheckAllowlist({ method: "GET", isRsc: false })).toBe(true);
    expect(shouldCheckAllowlist({ method: "POST", isRsc: true })).toBe(true);
    expect(shouldCheckAllowlist({ method: "POST", isRsc: false })).toBe(true);
  });

  it("skips in-app navigations and prefetches", () => {
    expect(shouldCheckAllowlist({ method: "GET", isRsc: true })).toBe(false);
    expect(shouldCheckAllowlist({ method: "HEAD", isRsc: true })).toBe(false);
  });
});
