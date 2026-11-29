/** Routes reachable without a session. The cron route checks CRON_SECRET itself. */
const PUBLIC_PREFIXES = ["/sign-in", "/auth/", "/api/cron/"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? pathname.startsWith(prefix) : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
