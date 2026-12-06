import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ fake: true })) }));
vi.mock("@/lib/sync/run-for-user", () => ({ requireUserId: vi.fn(async () => "user-1") }));
const setInsightsEnabled = vi.fn(async () => {});
vi.mock("@/lib/insights/store", () => ({ setInsightsEnabled: (...a: unknown[]) => setInsightsEnabled(...(a as [])) }));

import { setAiInsights } from "./ai-actions";

describe("setAiInsights", () => {
  beforeEach(() => setInsightsEnabled.mockClear());
  it("stores the choice for the signed-in user", async () => {
    expect(await setAiInsights(false)).toEqual({ ok: true });
    expect(setInsightsEnabled).toHaveBeenCalledWith({ fake: true }, "user-1", false);
  });
});
