import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { exposure, lookThrough, perf } from "./fixtures";
import { fingerprint, weightsOf } from "./fingerprint";
import { loadInsight, runGeneration, type RefreshDeps } from "./refresh";
import type { InsightContent } from "./schema";
import type { InsightDb, StoredInsight } from "./store";
import { buildInsightInput } from "./summary";

const input = buildInsightInput({ exposure: exposure(), lookThrough: lookThrough(), perf: perf() });
const knowledge = { text: "k", version: "v1" };
const content: InsightContent = { headline: "h", philosophy: "p", tactical: [], scorecard: [], guardrails: [], allocation: [], riskNote: "r", allocationNote: "a" };
const now = new Date("2026-12-06T12:00:00Z");
const db = {} as InsightDb;

function deps(stored: Record<string, StoredInsight | null>, over: Partial<RefreshDeps> = {}) {
  const scheduled: (() => Promise<void>)[] = [];
  const d: RefreshDeps = {
    configured: () => true,
    enabled: async () => true,
    knowledge: async () => knowledge,
    now: () => now,
    schedule: (fn) => void scheduled.push(fn),
    backgroundDb: () => db,
    getInsight: vi.fn(async (_db, _u, scope: string) => stored[scope] ?? null),
    claimGeneration: vi.fn(async () => true),
    saveInsight: vi.fn(async () => {}),
    failInsight: vi.fn(async () => {}),
    generate: vi.fn(async () => ({ ok: true as const, content, model: "claude-opus-5-5" })),
    ...over,
  };
  return { d, scheduled };
}
const ready = (fp: string | null, p: Partial<StoredInsight> = {}): StoredInsight => ({
  status: "ready",
  fingerprint: fp,
  weights: weightsOf(input),
  knowledgeVersion: "v1",
  model: "claude-opus-5-5",
  content,
  generatedAt: "2026-12-01T00:00:00Z",
  startedAt: "2026-12-01T00:00:00Z",
  ...p,
});

describe("loadInsight", () => {
  it("shows a fresh row without scheduling anything", async () => {
    const { d, scheduled } = deps({ all: ready(fingerprint(input, "v1")) });
    const view = await loadInsight(db, "u", "all", input, d);
    expect(view).toMatchObject({ state: "ready", stale: false, content });
    expect(scheduled).toHaveLength(0);
  });

  it("shows the old row and schedules one run when stale", async () => {
    const { d, scheduled } = deps({ all: ready("old") });
    const view = await loadInsight(db, "u", "all", input, d);
    expect(view).toMatchObject({ state: "ready", stale: true, content });
    expect(scheduled).toHaveLength(1);
  });

  it("is pending on first run", async () => {
    const { d, scheduled } = deps({});
    expect((await loadInsight(db, "u", "all", input, d)).state).toBe("pending");
    expect(scheduled).toHaveLength(1);
  });

  it("does not retry automatically soon after a failure", async () => {
    const { d, scheduled } = deps({ all: ready("old", { status: "failed", startedAt: "2026-12-06T11:00:00Z" }) });
    expect((await loadInsight(db, "u", "all", input, d)).state).toBe("failed");
    expect(scheduled).toHaveLength(0);
  });

  it("Final#4: treats a run that died mid-generation like a failure, not something to retry at once", () => {
    const { d, scheduled } = deps({ all: ready("old", { status: "generating", startedAt: "2026-12-06T11:50:00Z" }) });
    return loadInsight(db, "u", "all", input, d).then(() => expect(scheduled).toHaveLength(0));
  });

  it("is off when not configured or turned off, empty with no holdings", async () => {
    expect((await loadInsight(db, "u", "all", input, deps({}, { configured: () => false }).d)).state).toBe("off");
    expect((await loadInsight(db, "u", "all", input, deps({}, { enabled: async () => false }).d)).state).toBe("off");
    expect((await loadInsight(db, "u", "all", { ...input, holdings: [] }, deps({}).d)).state).toBe("empty");
  });

  it("RF5: reads each scope separately", async () => {
    const { d } = deps({ all: ready(fingerprint(input, "v1")), p1: null });
    expect((await loadInsight(db, "u", "p1", input, d)).state).toBe("pending");
    expect((await loadInsight(db, "u", "all", input, d)).state).toBe("ready");
  });
});

describe("runGeneration", () => {
  it("RF3: does nothing when another run holds the claim", async () => {
    const { d } = deps({}, { claimGeneration: vi.fn(async () => false) });
    await runGeneration("u", "all", input, d);
    expect(d.generate).not.toHaveBeenCalled();
  });

  it("saves on success and records failure otherwise", async () => {
    const good = deps({});
    await runGeneration("u", "all", input, good.d);
    expect(good.d.saveInsight).toHaveBeenCalledWith(db, "u", "all", expect.objectContaining({ fingerprint: fingerprint(input, "v1"), weights: weightsOf(input), knowledgeVersion: "v1", content }));
    const bad = deps({}, { generate: vi.fn(async () => ({ ok: false as const, error: "nope" })) });
    await runGeneration("u", "all", input, bad.d);
    expect(bad.d.failInsight).toHaveBeenCalledWith(db, "u", "all", "nope");
  });
});
