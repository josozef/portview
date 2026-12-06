import type { DashboardData } from "@/lib/dashboard/load";
import { availablePeriods, buildPerformance } from "@/lib/dashboard/performance";

import { buildInsightInput, type InsightInput } from "./summary";

/**
 * The assessment always uses the same window (the last year, or since start when shorter), so it does
 * not change when the dashboard's period switch does.
 */
export function insightInputFromDashboard(data: DashboardData): InsightInput {
  const period = availablePeriods(data.points, data.today).includes("1y") ? "1y" : "all";
  const perf = buildPerformance({ points: data.points, prices: data.prices, rates: data.riskFree, period, benchmarkId: "SPY", today: data.today });
  return buildInsightInput({ exposure: data.exposure, lookThrough: data.lookThrough, perf });
}

export const insightScope = (portfolioId: string | null) => portfolioId ?? "all";
