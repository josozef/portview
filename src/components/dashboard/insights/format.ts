import type { InsightView } from "@/lib/insights/refresh";

const MODEL_LABELS: Record<string, string> = { "claude-opus-5-5": "Claude Opus 5.5" };

export const modelLabel = (model: string | null) => (model ? (MODEL_LABELS[model] ?? model) : null);

export const asOfDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : null;

/** True while a rebuild is expected to land soon, so the page should poll. */
export const awaitingUpdate = (v: InsightView) => v.state === "pending" || (v.state === "ready" && v.stale);
