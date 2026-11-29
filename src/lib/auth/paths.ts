/** Routes reachable without a session. The cron route checks CRON_SECRET itself. */
const PUBLIC_PREFIXES = ["/sign-in", "/auth/", "/api/cron/"];

export function isPublicPath(pathname: string): boolean {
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
  if (allowed !== true) return { redirect: "/sign-in?error=invite-only", signOut: true };
  if (pathname === "/sign-in") return { redirect: "/dashboard" };
  return "next";
}
