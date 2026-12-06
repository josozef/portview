"use server";

import { revalidatePath } from "next/cache";

import { etToday } from "@/lib/dates";
import { loadDashboard } from "@/lib/dashboard/load";
import { isInsightsConfigured } from "@/lib/insights/config";
import { insightInputFromDashboard, insightScope } from "@/lib/insights/dashboard-input";
import { runGeneration } from "@/lib/insights/refresh";
import { insightsEnabled, takeRefresh } from "@/lib/insights/store";
import { parsePortfolioId } from "@/lib/portfolios/portfolios";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { InsightDb } from "@/lib/insights/store";

export type RefreshResult = { ok: boolean; reason?: "cap" | "off" | "auth" | "empty" };

/** Rebuilds the portfolio read now, using one of today's manual refreshes. */
export async function refreshInsight(portfolio: string | null): Promise<RefreshResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "auth" };
  if (!isInsightsConfigured() || !(await insightsEnabled(supabase, user.id))) return { ok: false, reason: "off" };

  const parsed = portfolio ? parsePortfolioId(portfolio) : null;
  const portfolioId = parsed?.ok ? parsed.value : null;
  const data = await loadDashboard(supabase, portfolioId);
  const input = insightInputFromDashboard(data);
  if (!input.holdings.length) return { ok: false, reason: "empty" };

  const scope = insightScope(portfolioId);
  // Users can only read portfolio_insights; the counted write goes through the service role for this user.
  const admin = createAdminClient() as unknown as InsightDb;
  if (!(await takeRefresh(admin, user.id, scope, etToday(new Date())))) return { ok: false, reason: "cap" };
  await runGeneration(user.id, scope, input);
  revalidatePath("/dashboard");
  return { ok: true };
}
