const ET = "America/New_York";

/** Calendar parts of `d` in New York time. */
function etParts(d: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: ET, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false, weekday: "short",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isWeekend(isoDate: string): boolean {
  const day = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

/** Today's date in New York (YYYY-MM-DD). */
export function etToday(now: Date): string {
  return etParts(now).date;
}

/**
 * The US market date that end-of-day data reflects at `now`: today after the
 * 4 PM ET close, otherwise the previous weekday. Weekends roll back to Friday.
 * Exchange holidays aren't modeled; a holiday just repeats the prior value.
 */
export function marketDate(now: Date): string {
  const { date, hour } = etParts(now);
  let d = hour >= 16 ? date : addDays(date, -1);
  while (isWeekend(d)) d = addDays(d, -1);
  return d;
}
