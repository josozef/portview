# Diversification dashboard, release 1 (asset classes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Classify every position by what it moves with and replace the dashboard's Allocation card with an asset-class treemap, a short strip, a long/short panel and an unclassified note, plus a Settings section to classify unknown symbols.

**Architecture:** A shared `instrument_classes` table (seeded) plus per-user overrides drive a pure `classify()`; a pure `buildExposure()` sizes positions by market value (× direction × put sign) and aggregates by class/sub-class. `loadDashboard` feeds it; new presentational components render it.

**Tech Stack:** Next.js 16 App Router (Server Components, Server Functions), TypeScript strict, Supabase, Tailwind v4, shadcn/ui, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-diversification-dashboard-design.md` (Taxonomy + Release 1)

## Global Constraints

- Exposure is market value: `market_value × direction × optionSign` (put = −1, else +1). One function, `exposureOf`, so notional can replace it later.
- Every percentage is a share of **total value** (included accounts' net liq, cash included).
- Manual accounts count by entered value; futures account (`account_type = 'futures'`) → Cash; other manual accounts → Unclassified; `accounts.asset_class`/`sub_class` overrides both.
- Asset classes: `equities | bonds | commodities | currencies | cash | other`; sub-classes: `precious_metals | industrial_metals | energy | softs_agriculture | broad_commodities | fiat | crypto`. `unclassified` exists only in TS.
- Labels: Equities, Bonds, Commodities, Currencies, Cash, Other, Unclassified; Precious metals, Industrial metals, Energy, Softs & agriculture, Broad commodities, Fiat, Crypto.
- Shared tables: RLS on, `select` for authenticated, no write policies (service role / migrations only). User table: RLS scoped to `auth.uid()`.
- Update `src/types/database.ts` to match the migration. Use `text-gain`/`text-loss`, `tabular-nums`.
- App must build and render without Supabase env vars.

## Review Focus

1. Option whose `underlying_symbol` is null → fall back to its own symbol, then kind fallback (never throw); test in Task 2.
2. Position with `market_value` null (unpriced) → contributes 0 and is not listed as auto-classified noise; test in Task 3.
3. Total value ≤ 0 or no positions → percentages are 0, not NaN/Infinity; test in Task 3.
4. Lower-case or whitespace symbols from manual entry → matched case-insensitively after trim; test in Task 2.
5. User override row for a symbol also in the shared table → user row wins; test in Task 2.

---

### Task 1: Schema, seed and types

**Files:**
- Create: `supabase/migrations/20261205000000_instrument_classes.sql`
- Modify: `src/types/database.ts`

**Interfaces:**
- Produces: tables `instrument_classes(symbol text pk, asset_class text, sub_class text null, direction smallint default 1 check in (1,-1), tags text[] default '{}', look_through boolean default false, note text null)`; `user_instrument_classes(user_id uuid default auth.uid(), symbol text, asset_class, sub_class, direction, tags, created_at; pk (user_id, symbol))`; `accounts.asset_class text null`, `accounts.sub_class text null`. TS types `AssetClass`, `SubClass`, `InstrumentClassRow`, `UserInstrumentClassRow`.

- [ ] **Step 1: Write the migration.** `check` constraints on asset_class/sub_class values (Global Constraints), sub_class only allowed with commodities (commodity subs) or currencies (fiat, crypto); symbols stored upper-case (`check (symbol = upper(btrim(symbol)))`). Futures roots stored with a leading `/` (e.g. `/GC`).
- [ ] **Step 2: Seed rows** (`insert ... on conflict do nothing`):
  - Equities, look_through: SPY, QQQ, MCHI, INDA, TAN, VTI, VOO, IVV, VXUS, VEA, VWO, EFA, EEM, IWM, DIA; COPX, REMX, XME, PICK, GDX, GDXJ with tag `commodity-linked`; HEFT goes to Other (note "Hedgeye Fourth Turning, fund of funds"), look_through false.
  - Equities, direction −1: SH, PSQ, SDS, SQQQ, SPXU.
  - Bonds (look_through false): STOT, AGG, BND, TLT, IEF, SHY, BIL, SGOV, LQD, HYG, TIP, MUB, VTEB, BNDX; direction −1: TBF, TBT, TMV.
  - Commodities: precious_metals GLD, IAU, GLDM, SGOL, SLV, SIVR, PPLT, PALL, /GC, /SI, /PL, /PA, /MGC; industrial_metals CPER, DBB, /HG; energy USO, BNO, UNG, UGA, DBO, /CL, /MCL, /NG, /RB, /HO, /BZ; softs_agriculture DBA, CORN, WEAT, SOYB, CANE, /ZC, /ZS, /ZW, /KC, /SB, /CC, /CT, /LE, /HE, /OJ; broad_commodities FTGC, DBC, PDBC, GSG, BCI, COMT.
  - Currencies: fiat UUP, UDN, FXE, FXY, FXB, FXF, FXC, FXA, /6E, /6J, /6B, /6A, /6C, /6S, /DX; crypto IBIT, FBTC, GBTC, BITB, ARKB, BITO, ETHA, ETHE, /BTC, /MBT, /ETH, /MET.
  - Equity index futures (equities): /ES, /MES, /NQ, /MNQ, /RTY, /M2K, /YM, /MYM. Treasury futures (bonds): /ZN, /ZB, /ZF, /ZT, /UB.
- [ ] **Step 3: RLS + policies** as in Global Constraints (follow `benchmark_prices` and `portfolios` patterns).
- [ ] **Step 4: Update `src/types/database.ts`**: `AssetClass`, `SubClass` unions; rows; add both tables to `Tables`; add `asset_class: AssetClass | null; sub_class: SubClass | null` to `AccountRow`.
- [ ] **Step 5: `npx tsc --noEmit`** → no errors. Commit `feat: instrument classes schema and seed`.

### Task 2: Taxonomy and classify()

**Files:**
- Create: `src/lib/allocation/taxonomy.ts`, `src/lib/allocation/classify.ts`, `src/lib/allocation/classify.test.ts`

**Interfaces:**
- Produces (`taxonomy.ts`): `ClassKey = AssetClass | "unclassified"`; `CLASS_ORDER: ClassKey[]` = equities, bonds, commodities, currencies, other, unclassified, cash; `CLASS_LABEL: Record<ClassKey,string>`; `SUB_CLASS_LABEL: Record<SubClass,string>`; `SUB_CLASSES: Record<"commodities"|"currencies", SubClass[]>`.
- Produces (`classify.ts`):
  - `type ClassRule = { asset_class: AssetClass; sub_class: SubClass | null; direction: 1 | -1; tags: string[] }`
  - `type ClassLookup = (key: string) => ClassRule | undefined` and `makeLookup(shared: ClassRule & {symbol}[], user: same[]): ClassLookup` (user wins; keys upper-cased, trimmed).
  - `classKeyFor(p: { symbol: string; kind: PositionKind; underlying_symbol: string | null }): string` — option → underlying (fallback own symbol); future → `/` + root, root = symbol without leading `/`, minus a trailing month code `[FGHJKMNQUVXZ]` + 1–2 digits; else symbol. Upper-cased, trimmed.
  - `type Classified = { assetClass: ClassKey; subClass: SubClass | null; direction: 1 | -1; tags: string[]; auto: boolean }`
  - `classify(p: { symbol; kind; description; underlying_symbol }, lookup: ClassLookup): Classified` — rule hit → `auto:false`; else kind fallback (stock → equities; etf/mutual_fund → bonds if `/\b(bond|treasury|aggregate|income|fixed)\b/i` matches description else equities; bond → bonds; cash_equivalent → cash) with `auto:true`; else `unclassified`, `auto:true`.

- [ ] **Step 1: Tests** (`classify.test.ts`):
  - `classKeyFor` — `{symbol:"SPY 261219P00500000",kind:"option",underlying_symbol:"SPY"}` → `"SPY"`; option with null underlying → own symbol; `{symbol:"/GCZ26",kind:"future"}` → `"/GC"`; `"/CLF7"` → `"/CL"`; `" gld "` stock → `"GLD"`.
  - `classify` — GLD with shared rule precious_metals → `{assetClass:"commodities",subClass:"precious_metals",auto:false}`; GLD call (underlying GLD) → same; TBF rule direction −1 → `direction:-1`; user rule for GLD = other overrides shared; unknown stock → equities auto; unknown "ISHARES TREASURY BOND ETF" etf → bonds auto; kind "other" unknown → unclassified auto; cash_equivalent → cash.
- [ ] **Step 2: Run `npx vitest run src/lib/allocation/classify.test.ts`** → FAIL (module missing).
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run tests** → PASS. Commit `feat: classify positions by what they move with`.

### Task 3: Exposure sizing and aggregation

**Files:**
- Create: `src/lib/allocation/exposure.ts`, `src/lib/allocation/exposure.test.ts`
- Delete: `src/lib/allocation/buckets.ts`, `src/lib/allocation/buckets.test.ts` (after Task 4 stops importing them)

**Interfaces:**
- Consumes: `classify`, `ClassLookup`, `ClassKey` (Task 2).
- Produces:
  - `type ExposureInput = { symbol; kind; description; underlying_symbol; option_type: "call"|"put"|null; market_value: number | null; label?: string }` (manual accounts pass a synthetic input, see Task 4)
  - `exposureOf(marketValue: number, direction: 1|-1, optionType: "call"|"put"|null): number`
  - `type ExposureSlice = { assetClass: ClassKey; subClass: SubClass | null; value: number; pct: number; items: { symbol: string; value: number }[] }`
  - `type ExposureSummary = { totalValue: number; cash: number; cashPct: number; long: ExposureSlice[]; short: ExposureSlice[]; longPct: number; shortPct: number; netPct: number; grossPct: number; commodityLinked: number; commodityLinkedPct: number; autoClassified: string[]; unclassifiedValue: number; unclassifiedPct: number }`
  - `buildExposure(inputs: ExposureInput[], cash: number, totalValue: number, lookup: ClassLookup, overrides?: Map<ExposureInput, Classified>): ExposureSummary`
- Rules: each input classified (or taken from `overrides`, used for manual accounts); value = `exposureOf(mv ?? 0, …)`; inputs classified `cash` add to `cash`… except `cash_equivalent` positions, which are skipped (already in account cash). Positive values group into `long` by (class, sub-class); negative into `short`. Slices sorted by `CLASS_ORDER` then value desc; items sorted by |value| desc. `longPct`/`shortPct` = sums of non-cash long/short ÷ totalValue; net = long + short; gross = long − short. `commodityLinked` = sum of positive equities values tagged `commodity-linked`. `autoClassified` = distinct keys with `auto` true and non-zero value, excluding cash. All pct 0 when totalValue ≤ 0.

- [ ] **Step 1: Tests**: GLD 5000 + GLD put mv 300 (→ −300 precious metals short) + SPY 4000 + TBF 1000 (direction −1 → short bonds −1000) + cash 1000, total 11000 → long slices equities 4000 (36.4%), commodities/precious 5000; short slices bonds −1000, commodities/precious −300; longPct ≈ 0.818, shortPct ≈ −0.118, gross ≈ 0.936; COPX tagged → commodityLinked; mv null → value 0 and not in autoClassified; totalValue 0 → all pct 0; cash_equivalent position skipped; exposureOf(−200,1,"put") = 200.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. Commit `feat: market-value exposure by asset class`.

### Task 4: Load classes and wire the dashboard data

**Files:**
- Create: `src/lib/data/classes.ts`
- Modify: `src/lib/dashboard/load.ts` (allocation block, `DashboardData`)

**Interfaces:**
- Consumes: `makeLookup`, `buildExposure`, `classify` types.
- Produces: `loadClassLookup(supabase, keys: string[]): Promise<ClassLookup>` (reads `instrument_classes` and `user_instrument_classes` `in("symbol", keys)`; RLS limits the user table to the signed-in user). `DashboardData.exposure: ExposureSummary` replaces `allocation`.
- Manual accounts: one synthetic input per manual account with a latest snapshot: `{ symbol: "manual:" + id, label: display_name, market_value: total_value, kind: "other", … }` with an override `Classified`: account `asset_class` set → that (auto false); else `account_type === "futures"` → cash (adds to `cash`, auto false); else unclassified (auto true, listed by `label`). Synced accounts' `cash_value` sums into cash as today.

- [ ] **Step 1: Implement `loadClassLookup`** and swap `allocate` for `buildExposure` in `load.ts`; delete `buckets.ts` + test; `npx tsc --noEmit` passes once Task 5 updates the page (do Task 5 before committing if tsc fails on the page).
- [ ] **Step 2: Run `npm test`** → all pass. Commit with Task 5.

### Task 5: Dashboard UI

**Files:**
- Create: `src/lib/charts/squarify.ts`, `src/lib/charts/squarify.test.ts`, `src/components/dashboard/allocation-treemap.tsx`, `src/components/dashboard/long-short.tsx`
- Modify: `src/app/(app)/dashboard/page.tsx`; delete `src/components/dashboard/allocation.tsx`

**Interfaces:**
- Produces: `squarify<T extends { value: number }>(items: T[], width: number, height: number): (T & { x: number; y: number; w: number; h: number })[]` (squarified treemap, items with value ≤ 0 dropped, output in percent of the box: x,y,w,h ∈ [0,100]).
- `AllocationTreemap({ exposure }: { exposure: ExposureSummary })`: tiles for each long slice plus a Cash tile (cash > 0), label = sub-class label or class label, shows % of total value and dollars when the tile is big enough (`title` attribute always); colour family per class from `--chart-1..5` with lighter shades per sub-class (builder's call); clicking a tile toggles a small table of its items below the map (Client Component). Under it, a **Short** strip: one row per short slice with label, negative % and dollars in `text-loss`. A muted note when `commodityLinkedPct > 0`: "Commodity-linked equities (miners): X% of total value." A note when `unclassifiedPct > 0` or `autoClassified.length`: "N symbols were classified automatically or not at all. Classify symbols" linking `/settings#classify`.
- `LongShort({ exposure })`: four stats Long / Short / Net / Gross (% of total value, `tabular-nums`, short in `text-loss`), a diverging bar around zero, caption "Market value as a share of total value. Cash not counted as long. Futures exposure not included."

- [ ] **Step 1: squarify tests**: three items 6,3,1 in 100×100 → areas (w*h) ≈ 6000, 3000, 1000 within 0.5%; all tiles inside [0,100]; empty input → []; zero/negative values dropped.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement squarify + components; page renders `Asset allocation` card (treemap) and `Long / short exposure` card in place of the Allocation card.** **Step 4: `npm test`, `npx tsc --noEmit`, `npm run lint`** → clean. Commit `feat: asset allocation treemap and long/short panel`.

### Task 6: Settings: classify symbols and manual account class

**Files:**
- Create: `src/app/(app)/settings/class-actions.ts`, `src/components/settings/classify-symbols.tsx`, `src/lib/allocation/class-input.ts`, `src/lib/allocation/class-input.test.ts`
- Modify: `src/app/(app)/settings/page.tsx`, `src/app/(app)/settings/actions.ts` (`updateAccount` for manual accounts), `src/components/settings/accounts-list.tsx` or the manual account block

**Interfaces:**
- `parseClassChoice(raw: string): Parsed<{ asset_class: AssetClass; sub_class: SubClass | null } | null>` — values `"equities"`, `"commodities:precious_metals"`, …; `""` → null (clear). Rejects sub-class under the wrong class.
- `saveSymbolClass(symbol: string, _prev, form): Promise<ActionState>` upserts/deletes `user_instrument_classes` (direction from a "Moves opposite (inverse fund)" checkbox), `revalidatePath("/", "layout")`.
- Settings section `id="classify"` "Classify symbols": held symbols (keys from `classKeyFor` over the user's positions) that have no shared or user rule, plus those with a user rule; each with one select of all class/sub-class choices and the inverse checkbox. Empty state: "Every held symbol is classified."
- Manual accounts: an "Asset class" select (same choices plus "Default") saved to `accounts.asset_class/sub_class`.

- [ ] **Step 1: `class-input.test.ts`**: `"commodities:energy"` ok; `"bonds:crypto"` error; `""` → null; `"nope"` error.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`** → clean. Commit `feat: classify symbols in settings`.

### Task 7: Verify and hand over

- [ ] Apply the migration locally is Joe's step (`npx supabase db push` against his project, as in `docs/setup.md`); note it in the hand-over.
- [ ] Render check: `npm run dev` without env vars renders the dashboard empty state; demo screens (`/demo-screens`) still render (update `src/lib/demo/data.ts` only if a type change breaks it).
- [ ] Push `feature/diversification-dashboard`; send Joe the run commands; no PR until he approves.
