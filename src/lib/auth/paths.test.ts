import { describe, expect, it } from "vitest";

import { isMarketingPath, isPublicPath, routeFor, shouldCheckAllowlist } from "./paths";

describe("isPublicPath", () => {
  it("allows sign-in, auth callback and cron routes", () => {
    expect(isPublicPath("/sign-in")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/api/cron/sync")).toBe(true); // protected by CRON_SECRET instead
  });

  it("protects app routes", () => {
    expect(isPublicPath("/dashboard")).toBe(false);
    expect(isPublicPath("/sign-inx")).toBe(false);
  });
});

describe("marketing pages", () => {
  it("are public, exactly", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/features")).toBe(true);
    expect(isPublicPath("/features/")).toBe(true);
    expect(isMarketingPath("/featuresx")).toBe(false);
    expect(isPublicPath("/features/secret")).toBe(false);
  });

  it("are shown to signed-out visitors", () => {
    expect(routeFor({ pathname: "/", signedIn: false, allowed: null })).toBe("next");
    expect(routeFor({ pathname: "/features", signedIn: false, allowed: null })).toBe("next");
  });

  it("send signed-in members from the home page to the dashboard, but still show features", () => {
    expect(routeFor({ pathname: "/", signedIn: true, allowed: true })).toEqual({ redirect: "/dashboard" });
    expect(routeFor({ pathname: "/features", signedIn: true, allowed: true })).toBe("next");
  });

  it("don't sign out a session that isn't on the allowlist", () => {
    expect(routeFor({ pathname: "/", signedIn: true, allowed: false })).toBe("next");
    expect(routeFor({ pathname: "/features", signedIn: true, allowed: null })).toBe("next");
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
