const SHORT: Record<string, string> = { SPY: "S&P 500", QQQ: "Nasdaq-100", AGG: "US bonds", "60/40": "60/40", portfolio: "Portfolio" };

export const benchShort = (id: string) => SHORT[id] ?? id;

/** "16.0%", or "+16.0%" with `signed`; "−" is a real minus. */
export function pct1(v: number, signed = false): string {
  const s = `${Math.abs(v * 100).toFixed(1)}%`;
  return v < 0 ? `−${s}` : signed && v > 0 ? `+${s}` : s;
}

const fmt = (d: string, year: boolean) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });

/** "Dec 31, 2025 – Dec 4, 2026", or "Jan 2 – Dec 4, 2026" within one year. */
export function dateRange(start: string, end: string): string {
  return start.slice(0, 4) === end.slice(0, 4) ? `${fmt(start, false)} – ${fmt(end, true)}` : `${fmt(start, true)} – ${fmt(end, true)}`;
}
