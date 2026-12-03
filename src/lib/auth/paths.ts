/** Routes reachable without a session. The cron route checks CRON_SECRET itself. */
const PUBLIC_PREFIXES = ["/sign-in", "/auth/", "/api/cron/"];

/** Public marketing pages (src/app/(marketing)). Exact paths, so "/" doesn't open everything. */
const MARKETING_PATHS = ["/", "/features"];

export function isMarketingPath(pathname: string): boolean {
  return MARKETING_PATHS.includes(pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname);
}

export function isPublicPath(pathname: string): boolean {
  if (isMarketingPath(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? pathname.startsWith(prefix) : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export type RouteDecision = "next" | { redirect: string; signOut?: true };

/** Paths that never need the allowlist check (the callback sets the session; cron has its own secret). */
const SKIP_ALLOWLIST = ["/auth/", "/api/cron/"];

/**
 * What the proxy does with a request (spec §6.9). `allowed` is the allowlist result for a
 * signed-in user; anything but `true` (including a failed check) is treated as not allowed.
 */
export function routeFor({ pathname, signedIn, allowed }: { pathname: string; signedIn: boolean; allowed: boolean | null }): RouteDecision {
  if (!signedIn) return isPublicPath(pathname) ? "next" : { redirect: "/sign-in" };
  if (SKIP_ALLOWLIST.some((p) => pathname.startsWith(p))) return "next";
  // Marketing pages stay viewable for any session; signed-in members go from the home page to their dashboard.
  if (isMarketingPath(pathname)) return pathname === "/" && allowed === true ? { redirect: "/dashboard" } : "next";
  if (allowed !== true) return { redirect: "/sign-in?error=invite-only", signOut: true };
  if (pathname === "/sign-in") return { redirect: "/dashboard" };
  return "next";
}

/**
 * Whether the proxy should run the allowlist RPC for this request. In-app navigations and
 * prefetches (GET with the `RSC: 1` header) skip it to save a database round trip per click;
 * full page loads and server actions (POST) still check. New users are blocked at sign-up by
 * the Before User Created hook, so this only delays sign-out of a user removed from the list.
 */
export function shouldCheckAllowlist({ method, isRsc }: { method: string; isRsc: boolean }): boolean {
  return method === "POST" || !isRsc;
}
