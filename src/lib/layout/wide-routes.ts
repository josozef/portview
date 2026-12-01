/** Pages that use the full window width instead of the centered column. */
export const WIDE_ROUTES = ["/holdings"];

export function isWideRoute(pathname: string): boolean {
  return WIDE_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
