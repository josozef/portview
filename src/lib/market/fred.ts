/** 3-month T-bill rate (FRED DTB3) as annual decimals. */
export async function fetchFredDtb3(startDate: string, apiKey: string): Promise<{ date: string; annualRate: number }[]> {
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=DTB3&file_type=json&observation_start=${startDate}&api_key=${apiKey}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`FRED DTB3: HTTP ${res.status}`);
  const body = (await res.json()) as { observations?: { date: string; value: string }[] };
  return (body.observations ?? [])
    .filter((o) => o.value !== "." && Number.isFinite(Number(o.value)))
    .map((o) => ({ date: o.date, annualRate: Number(o.value) / 100 }));
}
