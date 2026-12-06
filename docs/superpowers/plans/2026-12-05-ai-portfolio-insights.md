# AI Portfolio Insights Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a cached, per-user AI assessment (philosophy read, scorecard, guardrail flags, allocation notes) to the dashboard, grounded in the user's computed data and two shared knowledge files.

**Architecture:** Pure TS modules build a dollar-free portfolio summary, deterministic guardrail gaps and a fingerprint. A generator sends summary + knowledge to Claude with a JSON schema and rejects ungrounded numbers. Results live in `portfolio_insights`, keyed by user and scope; the dashboard shows the stored row and regenerates in the background (`after()`) when the fingerprint or knowledge version changes.

**Tech Stack:** Next.js 16 App Router, TypeScript strict, Supabase (RLS), `@anthropic-ai/sdk`, Vitest, shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-12-05-ai-portfolio-insights-design.md` (knowledge: `src/lib/insights/knowledge/*.md`).

## Global Constraints

- Model `claude-opus-5-5`, adaptive thinking (omit `thinking`), `output_config.effort: "medium"`, `max_tokens: 16000`, server-side fallbacks (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). Read the claude-api skill's `typescript/claude-api/README.md` and `tool-use.md` (structured outputs) before writing the call; check `stop_reason === "refusal"` before reading content.
- `ANTHROPIC_API_KEY` is server-only (add to the CLAUDE.md server-only list). The app must build and render without it: insight UI hides.
- Never send dollar amounts, account numbers, account names, emails or user ids to the model. Only symbols, names, classes, weights (fractions) and ratios.
- Model may quote numbers only from the summary or knowledge files. Every AI block shows "as of" date, model label and the exact copy `Insight, not financial advice.`
- Weights in `ExposureSummary` and `LookThrough` are fractions (0-1); `Weighted.vsBenchmark = pct - benchmarkPct`. Keep fractions throughout; format only in UI.
- New table gets RLS scoped to `auth.uid()`; update `src/types/database.ts`. Migration file in `supabase/migrations/`.
- Use `text-gain`/`text-loss`, `tabular-nums`; reuse existing `Card` components; viz colors from `--viz-*`.
- Branch `feature/ai-portfolio-insights`. No PR until Joe has tested locally.
- Next 16: read `node_modules/next/dist/docs/` for `after()` and `outputFileTracingIncludes` before using them.

## Review Focus

1. **Empty or tiny portfolio** (no positions, or all cash): no generation is attempted; the card says there is nothing to assess.
2. **Risk stats null** (fewer than 20 daily returns, `RiskStats` null): summary omits them, prompt says they are unavailable, guardrails skip the volatility/beta rules.
3. **Two dashboard loads at once while stale:** only one generation runs (claim is atomic); the other load shows the old row.
4. **Model returns a number not in the inputs, refuses, or returns invalid JSON:** one retry, then `status = 'failed'` with the previous good content still shown.
5. **Portfolio filter switch** (`?portfolio=<id>`): each scope has its own row and fingerprint; switching does not overwrite the "all" assessment.

Each is pinned by a test in the owning task (marked RF1-RF5).

---

## File Structure

- `src/lib/insights/knowledge.ts` — loads the two md files, returns text + combined version.
- `src/lib/insights/config.ts` — model id, thresholds, market-portfolio weights, daily refresh cap.
- `src/lib/insights/summary.ts` — `buildInsightInput` (dollar-free summary).
- `src/lib/insights/guardrails.ts` — deterministic gaps and flags.
- `src/lib/insights/fingerprint.ts` — staleness fingerprint.
- `src/lib/insights/schema.ts` — output JSON schema, type, parser.
- `src/lib/insights/grounding.ts` — ungrounded-number check.
- `src/lib/insights/prompt.ts` — system prompt + user message.
- `src/lib/insights/generate.ts` — Claude call with retry.
- `src/lib/insights/store.ts` — Supabase read/claim/save/fail.
- `src/lib/insights/refresh.ts` — `loadInsight` (stale check + background run) and refresh cap.
- `src/app/(app)/dashboard/insight-actions.ts` — `refreshInsight` server action.
- `src/components/dashboard/insights/*` — card, note, chips, refresh button.
- `supabase/migrations/20261207000000_portfolio_insights.sql`.

---

### Task 1: Config, knowledge loader, SDK

**Files:**
- Create: `src/lib/insights/config.ts`, `src/lib/insights/knowledge.ts`, `src/lib/insights/knowledge.test.ts`
- Modify: `package.json` (add `@anthropic-ai/sdk`), `next.config.ts` (`outputFileTracingIncludes` for `src/lib/insights/knowledge/*.md` on `/dashboard`), `src/lib/supabase/env.ts` or new `src/lib/insights/env.ts`, `CLAUDE.md` (server-only key list), `.env.example` if present

**Interfaces:**
- Produces:
  - `INSIGHTS_MODEL = "claude-opus-5-5"`, `DAILY_REFRESH_CAP = 3`, `GENERATION_TIMEOUT_MS = 5 * 60_000`
  - `MARKET_PORTFOLIO: Record<"equities"|"bonds"|"commodities"|"currencies"|"other"|"cash", number>` = `{ equities: 0.498, bonds: 0.427, commodities: 0.036, other: 0.038, currencies: 0, cash: 0 }` (from Conventional Playbook S1: equity 44.8 + private equity 5.0; all bond/credit lines; gold; real estate)
  - `THRESHOLDS = { holdingPct: 0.10, sectorMultiple: 2, classGap: 0.15, volVsSpyHigh: 1.5, volVs6040Low: 0.5, betaHigh: 1.3, betaLow: 0.5, fingerprintBucket: 0.02 }`
  - `isInsightsConfigured(): boolean` (true when `ANTHROPIC_API_KEY` set)
  - `loadKnowledge(): Promise<{ text: string; version: string }>` — `version` = the two frontmatter `version` values joined with `+`; cached in module scope (file content, not a client).

- [ ] **Step 1:** Test `loadKnowledge` returns text containing `"# Conventional Playbook"` and `"# High Performers"` and `version === "2026-12-05+2026-12-05"`.
- [ ] **Step 2:** Run `npx vitest run src/lib/insights/knowledge.test.ts` → FAIL.
- [ ] **Step 3:** Implement with `fs/promises` + `path.join(process.cwd(), "src/lib/insights/knowledge", file)`; parse `version:` line from frontmatter. Add config constants, env check, SDK dependency, tracing include.
- [ ] **Step 4:** Test passes; `npm run build` passes without `ANTHROPIC_API_KEY`.
- [ ] **Step 5:** Commit `feat: insights config and knowledge loader`.

### Task 2: Portfolio summary and guardrails

**Files:**
- Create: `src/lib/insights/summary.ts`, `src/lib/insights/guardrails.ts`, tests beside each

**Interfaces:**
- Consumes: `ExposureSummary`, `LookThrough`, `Performance` (`risk: RiskRow[]`, `riskFreeAvg`, `start`, `end`), config from Task 1.
- Produces:
  ```ts
  type InsightHolding = { symbol: string; assetClass: ClassKey; subClass: SubClass | null; side: "long" | "short"; pct: number };
  type GuardrailGap = { id: string /* `${kind}:${key}` */; kind: "class" | "sector" | "holding" | "volatility" | "beta"; key: string; pct: number; reference: number | null; severity: "info" | "warn"; direction: "over" | "under" | "risky" | "cautious" };
  type InsightInput = {
    period: { start: string; end: string };
    holdings: InsightHolding[];               // sorted by pct desc
    classes: { key: ClassKey; pct: number; marketPortfolio: number | null }[];
    cashPct: number; longPct: number; shortPct: number; commodityLinkedPct: number;
    sectors: { key: string; pct: number; benchmarkPct: number | null }[];
    regions: { key: string; pct: number; benchmarkPct: number | null }[];
    style: StyleGrid | null;
    risk: { id: string; label: string; stats: Omit<RiskStats, "annualised"> | null }[];
    riskFreeAvg: number | null;
    gaps: GuardrailGap[];
  };
  buildInsightInput(args: { exposure: ExposureSummary; lookThrough: LookThrough; perf: Performance }): InsightInput
  computeGaps(input: Omit<InsightInput, "gaps">): GuardrailGap[]
  ```
- Holdings come from `exposure.long/short[].items` (summed per symbol, `pct = value / exposure.totalValue`); no `value` field leaves this module.

- [ ] **Step 1:** Tests for `buildInsightInput`: (a) `JSON.stringify(result)` contains no number equal to any input `value` or `totalValue` (dollar-free); (b) holdings sorted desc, pct sums ≈ long+short; (c) RF2: `perf.risk` with `stats: null` yields `stats: null` and no volatility/beta gaps; (d) RF1: empty exposure gives `holdings: []`, `gaps: []`.
- [ ] **Step 2:** Tests for `computeGaps`: holding at 0.12 → `{kind:"holding", severity:"warn", direction:"over"}`; holding at 0.09 → none; sector pct 0.40 with benchmarkPct 0.18 → sector warn; equities 0.80 vs 0.498 → class warn over; commodities 0.20 vs 0.036 → class warn over; bonds 0 vs 0.427 → class warn under; portfolio vol 0.30 vs SPY 0.15 → volatility risky; vol 0.04 vs 60/40 0.10 → cautious; beta 1.4 → beta risky.
- [ ] **Step 3:** Run `npx vitest run src/lib/insights/` → FAIL.
- [ ] **Step 4:** Implement. `benchmarkPct = pct - vsBenchmark` when `vsBenchmark !== null`. Class gap compares long-side class pct (plus cash) to `MARKET_PORTFOLIO`; unclassified gets `marketPortfolio: null`, no gap.
- [ ] **Step 5:** Tests pass. Commit `feat: dollar-free insight summary and guardrail gaps`.

### Task 3: Fingerprint, output schema, grounding

**Files:**
- Create: `src/lib/insights/fingerprint.ts`, `src/lib/insights/schema.ts`, `src/lib/insights/grounding.ts`, tests beside each

**Interfaces:**
- Consumes: `InsightInput`, `THRESHOLDS.fingerprintBucket`.
- Produces:
  ```ts
  fingerprint(input: InsightInput, knowledgeVersion: string): string   // sha256 hex of holdings (symbol, side, pct rounded to bucket) + knowledgeVersion
  type InsightContent = {
    philosophy: string;                                   // 150-250 words
    scorecard: string[];                                  // 2-5 bullets
    guardrails: { gapId: string; title: string; detail: string }[]; // gapId must match a GuardrailGap.id
    allocation: { classKey: string; note: string }[];
    riskNote: string;                                     // 2-3 sentences
    allocationNote: string;                               // 2-3 sentences
  };
  INSIGHT_SCHEMA: object                                  // JSON schema for output_config.format, additionalProperties false, all required
  parseInsightContent(raw: unknown, gaps: GuardrailGap[]): InsightContent | null   // null if shape wrong or a gapId is unknown
  ungroundedNumbers(content: InsightContent, sources: string[]): string[]
  ```
- `ungroundedNumbers` extracts numeric tokens (`\d+(\.\d+)?%?`) from all text fields, ignores years 1900-2100 and integers under 10 without `%`, and returns those that match no number in `sources` after normalizing: a source fraction `0.123` also matches `12.3%` and `12%` (round to 0 or 1 decimal); source percent strings match as written.

- [ ] **Step 1:** Tests: fingerprint equal when a weight moves 0.005; different when a holding is added or a weight crosses a 0.02 bucket or knowledge version changes. `parseInsightContent` returns null for missing field and for unknown `gapId`. `ungroundedNumbers`: "Sharpe 0.45" with knowledge containing `0.45` → `[]`; "weight 12%" with input `0.1204` → `[]`; "top funds average 1.2 Sharpe" with no `1.2` in sources → `["1.2"]`; "since 1965" → `[]`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (`node:crypto` for sha256). **Step 4:** Pass.
- [ ] **Step 5:** Commit `feat: insight fingerprint, schema and grounding check`.

### Task 4: Storage

**Files:**
- Create: `supabase/migrations/20261207000000_portfolio_insights.sql`, `src/lib/insights/store.ts`, `src/lib/insights/store.test.ts`
- Modify: `src/types/database.ts`

**Interfaces:**
- Table `portfolio_insights`: `id uuid pk default gen_random_uuid()`, `user_id uuid not null references auth.users on delete cascade`, `scope text not null` (`'all'` or a portfolio uuid as text), `status text not null check (status in ('ready','generating','failed'))`, `fingerprint text`, `knowledge_version text`, `model text`, `content jsonb`, `generated_at timestamptz`, `started_at timestamptz`, `error text`, `refresh_day date`, `refresh_count int not null default 0`, `unique (user_id, scope)`. RLS: select/insert/update where `user_id = auth.uid()`.
- Table `user_preferences`: `user_id uuid pk references auth.users on delete cascade`, `ai_insights_enabled boolean not null default true`. RLS same.
- Produces (all take the per-request server `Supabase` client):
  ```ts
  type StoredInsight = { status: "ready"|"generating"|"failed"; fingerprint: string|null; knowledgeVersion: string|null; model: string|null; content: InsightContent|null; generatedAt: string|null; startedAt: string|null };
  getInsight(sb, userId, scope): Promise<StoredInsight | null>
  claimGeneration(sb, userId, scope, now: Date): Promise<boolean>   // upsert/update to 'generating' only if no row, or status != 'generating', or started_at older than GENERATION_TIMEOUT_MS
  saveInsight(sb, userId, scope, row: { fingerprint; knowledgeVersion; model; content }): Promise<void>  // status 'ready', generated_at now()
  failInsight(sb, userId, scope, error: string): Promise<void>       // status 'failed', keeps previous content
  takeRefresh(sb, userId, scope, today: string): Promise<boolean>    // increments refresh_count for today; false at DAILY_REFRESH_CAP
  insightsEnabled(sb, userId): Promise<boolean>; setInsightsEnabled(sb, userId, on: boolean): Promise<void>
  ```
- `claimGeneration` must be atomic: insert-on-conflict-do-nothing for the row, then a single `update ... where user_id, scope and (status <> 'generating' or started_at < cutoff)` and check the returned row count.

- [ ] **Step 1:** Unit tests with a mocked Supabase query builder: `claimGeneration` sends the conditional update and returns false when zero rows returned (RF3); `failInsight` does not null `content`; `takeRefresh` resets count on a new day and returns false on the 4th call same day.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Write migration, types, store. **Step 4:** Pass; `npx tsc --noEmit` clean.
- [ ] **Step 5:** Joe runs `npx supabase db push --remote` when testing. Commit `feat: portfolio_insights storage`.

### Task 5: Prompt and generator

**Files:**
- Create: `src/lib/insights/prompt.ts`, `src/lib/insights/generate.ts`, `src/lib/insights/generate.test.ts`

**Interfaces:**
- Consumes: `InsightInput`, `loadKnowledge`, `INSIGHT_SCHEMA`, `parseInsightContent`, `ungroundedNumbers`, config.
- Produces:
  ```ts
  systemPrompt(knowledgeText: string): string
  userMessage(input: InsightInput): string     // "Portfolio summary (weights are fractions of total value):\n" + JSON
  type GenerateResult = { ok: true; content: InsightContent; model: string } | { ok: false; error: string };
  generateInsight(input: InsightInput, deps?: { client?: Anthropic; knowledge?: { text: string; version: string } }): Promise<GenerateResult>
  ```
- System prompt must state, in this order: role (objective portfolio analyst describing, not advising); philosophy task (infer the worldview the positions express: macro, inflation, rates, business and long-term debt cycle, industry themes; compare construction with MPT market portfolio and the conventional advisor approach; do not judge whether the user's beliefs match); scorecard task (compare risk stats with the benchmarks in the summary and the knowledge figures); guardrails (write one item per supplied gap, never invent gaps); grounding rule (quote numbers only from the summary or knowledge, name the knowledge source id like [S2]/[H4], otherwise compare qualitatively; weights are fractions, show as percents); no buy/sell/hold recommendations, no forecasts; plain language, no hedging filler; then the knowledge text. Mark the system block `cache_control: { type: "ephemeral" }`.
- `generateInsight`: create client per call (never module scope); call with Global Constraints settings + `output_config.format` = JSON schema; on refusal, invalid JSON, `parseInsightContent` null, or non-empty `ungroundedNumbers(content, [userMessage, knowledge.text])` → retry once appending a user note listing the problem; second failure → `{ ok: false }`.

- [ ] **Step 1:** Tests with a fake client: valid JSON → ok; first response has ungrounded "1.2" then valid → ok and called twice (RF4); refusal twice → `ok:false`; `userMessage` contains no dollar values (reuse Task 2 fixture).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Pass.
- [ ] **Step 5:** Manual check: script `scripts/insight-dry-run.ts` (tsx) builds an input from `src/lib/demo/data.ts` and prints the result; run once with a real key, read the output for tone and grounding. Commit `feat: insight prompt and generator`.

### Task 6: Stale check, background run, refresh action

**Files:**
- Create: `src/lib/insights/refresh.ts`, `src/lib/insights/refresh.test.ts`, `src/app/(app)/dashboard/insight-actions.ts`

**Interfaces:**
- Consumes: store (Task 4), `generateInsight`, `fingerprint`, `loadKnowledge`.
- Produces:
  ```ts
  type InsightView = { state: "off" | "empty" | "pending" | "ready" | "failed"; content: InsightContent | null; generatedAt: string | null; model: string | null; gaps: GuardrailGap[]; stale: boolean };
  loadInsight(sb, userId: string, scope: string, input: InsightInput): Promise<InsightView>
  runGeneration(sb, userId, scope, input, fp: string, knowledgeVersion: string): Promise<void>  // claim → generate → save/fail
  refreshInsight(scope: string): Promise<{ ok: boolean; reason?: "cap" | "off" }>   // "use server"; auth user; takeRefresh; schedules runGeneration via after()
  ```
- `loadInsight` rules: not configured or preference off → `off`; `input.holdings.length === 0` → `empty` (RF1); compute fp; row missing or `fingerprint !== fp` or `knowledgeVersion` differs → `stale: true` and schedule `runGeneration` with `after()`; return stored content if any (`ready`, `stale` flag) else `pending`. Scope is `portfolioId ?? "all"` (RF5).
- `runGeneration` uses the request's Supabase client inside `after()` (verify in Next docs that cookies-based client works there; if not, use `admin.ts` after asserting the row's `user_id` equals the authenticated user captured before `after()`).

- [ ] **Step 1:** Tests (mock store + generator): matching fp → no generation scheduled; changed fp → scheduled once and old content returned with `stale: true`; claim false → generate not called (RF3); generator failure → `failInsight` called; scopes `"all"` and a uuid read/write separate rows (RF5).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Pass.
- [ ] **Step 5:** Commit `feat: stale-driven insight generation and refresh action`.

### Task 7: Dashboard UI

**Files:**
- Create: `src/components/dashboard/insights/portfolio-read-card.tsx`, `insight-note.tsx`, `guardrail-chips.tsx`, `refresh-insight-button.tsx` (client)
- Modify: `src/app/(app)/dashboard/page.tsx`, `src/components/dashboard/dashboard-body.tsx`, `src/components/dashboard/risk-panel.tsx`

**Interfaces:**
- Consumes: `InsightView`, `buildInsightInput`, `loadInsight`, `refreshInsight`.
- `DashboardBody` gets optional `insight?: InsightView`; when absent or `state === "off"` nothing renders (demo screens unchanged).
- Layout: `PortfolioReadCard` full width above the return hero row (philosophy paragraph, scorecard bullets, footer: "as of {date} · {model} · Insight, not financial advice.", refresh button). `InsightNote` (text + same footer, compact) under the risk table and inside the Asset allocation card. `GuardrailChips` above the allocation treemap and risk table: one chip per `guardrails` item matched to its gap, warn = amber, info = muted, title visible, detail in a hover card (reuse the existing hover card component). Per-class notes in the allocation hover card when present.
- States: `pending` → skeleton with "Writing your portfolio read…"; `empty` → "Add holdings to get a portfolio read."; `failed` with content → content + "Couldn't refresh; showing {date}."; `failed` without content → message + refresh button. Refresh button disabled with "Daily refresh limit reached" when the action returns `cap`.

- [ ] **Step 1:** Wire page: build input from `data.exposure`, `data.lookThrough`, `perf`; get user id from `supabase.auth.getUser()`; call `loadInsight` inside the existing Suspense boundary.
- [ ] **Step 2:** Build components; add a `/demo-screens` entry with a made-up `InsightView` fixture (never real data) for visual check.
- [ ] **Step 3:** `npm run lint && npx tsc --noEmit && npm test && npm run build` all pass (build also without `ANTHROPIC_API_KEY`).
- [ ] **Step 4:** Screenshot `/demo-screens` light and dark into project files `previews/` for Joe.
- [ ] **Step 5:** Commit `feat: portfolio read card, insight notes and guardrail chips`.

### Task 8: Settings privacy note and opt-out

**Files:**
- Modify: `src/app/(app)/settings/page.tsx`, `src/app/(app)/settings/actions.ts`

**Interfaces:**
- Consumes: `insightsEnabled`, `setInsightsEnabled`.
- Section "AI portfolio read": copy "An AI model (Claude, by Anthropic) reads a summary of your holdings: symbols, asset classes and percentages. It never sees dollar amounts, account numbers or your name. Anthropic does not train on this data." plus a switch bound to `ai_insights_enabled`.

- [ ] **Step 1:** Add server action `setAiInsights(on: boolean)`; test it calls `setInsightsEnabled` with the auth user.
- [ ] **Step 2:** Add the section and switch; turning off makes the dashboard render nothing (`state: "off"`).
- [ ] **Step 3:** Lint, types, tests, build pass. **Step 4:** Commit `feat: AI insights privacy note and opt-out`.

### Task 9: Hand-off for local test

- [ ] Push branch; tell Joe: `git fetch origin && git checkout feature/ai-portfolio-insights && npm install && npx supabase db push --remote && npm run dev`, plus add `ANTHROPIC_API_KEY` to `.env.local` (and later Vercel production). He reviews the first real read for accuracy and tone; PR only after he says it's good.
