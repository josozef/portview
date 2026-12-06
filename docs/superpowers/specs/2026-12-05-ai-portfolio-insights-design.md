# AI portfolio insights: design

Date: 2026-12-05. Status: draft for Joe's review. Thread: "Brainstorm AI insights for dashboard".

## Why

Joe wants the dashboard to tell him things the charts don't:

1. **How he compares** with industry averages, the highest-performing investors and funds.
2. **What philosophy his portfolio expresses**: his view of the economy, industries, the business
   cycle and the long-term debt cycle, read objectively from the holdings alone. He has done this
   with Gemini by uploading positions and found the read "dead nuts accurate". The point is a
   mirror: the reader sees whether the expression matches their beliefs, and may question them.
3. **A check on himself**: be told when he is notably overweight, underweight, concentrated, too
   cautious or too risky.

It must work for future users too, not only Joe.

## Goals

- Four short write-ups per user: **philosophy read**, **scorecard**, **guardrail flags**,
  **allocation notes**.
- Every number quoted is either the user's computed data or a cited figure from the shared
  knowledge files. No figures from the model's memory.
- Works the same for any user with no setup and no questionnaire.

## Non-goals

- The user does not write their thesis; the model does not grade "match vs your beliefs".
- No buy/sell/trade recommendations, no price targets, no forecasts of returns.
- No chat or follow-up questions in v1.
- No live market news.

## Anti-goals (would make this a failure even if it works)

- Made-up statistics ("top funds average a Sharpe of 1.2") that the sources don't support.
- Generic filler that would read the same for any portfolio.
- Advice-like wording ("you should sell X") that reads as personalized investment advice.
- Sending account numbers, names or dollar balances to the model provider.

## Constraints

- Next.js 16 on Vercel Hobby, Supabase with RLS, no AI in the app yet.
- Must build and render without the AI key set (cards just hide).
- Cost has to stay small per user as users grow.

## Approaches considered

1. **Nightly batch** for every user after the sync. Instant pages, predictable cost, but pays for
   inactive users and the nightly job grows with users.
2. **On demand** per card ("Explain" button). No cost unless used, but a 10-30 s wait every time
   and needs rate limits.
3. **Cached, rebuilt when stale** (chosen by Joe). The dashboard shows the saved assessment; when
   it is stale, a visit triggers regeneration in the background. No waiting, no cost for inactive
   users, no nightly fan-out.

## Design (decided)

### Two layers

1. **Shared knowledge** (generic, no user data, refreshed about yearly):
   `src/lib/insights/knowledge/conventional-playbook.md` and `high-performers.md`. Each figure has
   a source and date. First drafts are in this branch; both list gaps to fill before release.
2. **Per-user assessment**: generated from that user's portfolio summary plus the shared knowledge,
   stored, and reused until stale.

### What gets sent (the portfolio summary)

Built in TS from data the app already computes; no raw rows:

- Holdings: ticker, name, asset class, weight %, long/short, instrument kind. No dollar amounts,
  account numbers, account names or user identity.
- Exposure: asset-class weights, sector and region weights (look-through), style box, top
  exposures, long/short split.
- Risk/return for the period(s) shown: return, volatility, Sharpe, Sortino, max drawdown, beta,
  alpha, for the portfolio and for SPY, QQQ and 60/40 over the same window, plus the risk-free rate.
- **Guardrail gaps, computed in TS** (deterministic, so flags never depend on the model):
  - each asset class vs the global market portfolio weight (Conventional Playbook section 1),
    mapped to the app's classes;
  - each sector and region vs SPY / world-index weight;
  - single holding above 10% of value; sector above 2x its S&P weight;
  - portfolio volatility and beta vs SPY and 60/40.
  Thresholds live in one config module so they can be tuned.

### Generation

- Claude via the official `@anthropic-ai/sdk`, model `claude-opus-5-5`, adaptive thinking, with
  server-side refusal fallbacks. One request per assessment.
- System prompt (stable, cached): role, tone rules, grounding rule, the two knowledge files.
  User message: the portfolio summary JSON.
- **Structured output** (JSON schema) with four sections: `philosophy`, `scorecard`, `guardrails`
  (list of `{severity, title, detail}` that may only reference computed gaps), `allocation`
  (per class notes). Each section is short (philosophy about 150-250 words; others 2-5 sentences
  or bullets).
- **Grounding rule** in the prompt: quote numbers only from the summary or knowledge files; name
  the source for knowledge figures; if no figure exists, compare qualitatively.
- **Tone**: objective, plain, describes rather than prescribes. The philosophy read names the
  worldview the positions imply (e.g. inflation, debt cycle, reshoring, energy transition) and
  compares the construction with MPT and the conventional advisor approach.
- Rough cost: about 10-15 cents per assessment.

### Staleness and caching

- Table `portfolio_insights` (per user): `user_id`, `generated_at`, `model`, `knowledge_version`,
  `fingerprint`, `content jsonb`, `status`. RLS scoped to `auth.uid()`.
- **Fingerprint** = holdings set plus weights rounded to buckets, plus `knowledge_version`. Stale
  when the fingerprint changes meaningfully (a holding added or removed, or any weight moving past
  a threshold) or the knowledge files' version changes. A steady portfolio can keep its read for
  months.
- On dashboard load: show the stored assessment with "as of" date; if stale, start regeneration in
  the background and show the old one (or a placeholder on first run) until the new one lands.
- Manual "Refresh" button, capped at a few per user per day; one generation in flight per user.

### Where it shows on the dashboard

- New **"Portfolio read"** card at the top: philosophy read + scorecard.
- Risk card: 2-3 sentence note under the table.
- Asset allocation card: 2-3 sentence note plus per-class notes on hover/expand.
- Guardrail flags: small warning chips on the relevant card (allocation, sector, risk).
- Every AI block carries an "as of" date, a model label and "Insight, not financial advice."

### Privacy

- Only tickers, classifications and percentages leave the app. Anthropic's API does not train on
  API data. Users are told in Settings that an AI model reads their holdings summary, and the
  feature can be turned off per user.

## Amendment 2026-12-06: instrument facts and two more knowledge files

The first live reads misread positions: a long inverse Treasury fund was read as "short TBF, a bet that
yields fall", and bought puts as "sold puts collecting premium". Cause: each holding's `side` was its
exposure direction, and inverse funds and bought puts have short exposure. Fix:

- Each holding now carries `instrument`, `held` (long = bought, short = sold), `exposure`, a fund's
  `name`, and `gainsIf`, a payoff line computed in TS (`describeHolding` in `summary.ts`). Options are
  grouped per underlying and type ("KRE put"). The prompt treats these as authoritative.
- Two more shared knowledge files: `instrument-mechanics.md` (inverse/leveraged funds, bought vs sold
  options, futures) and `macro-lenses.md` (the growth/inflation quadrants macro funds use, plus rates, credit,
  liquidity, currency and style dials). Both are neutral vocabulary, not forecasts; Joe asked that the
  macro file avoid his own frameworks (for example Fourth Turning) to keep personal bias out.
- `PROMPT_VERSION` 3 rewrites stored reads.

## Amendment 2026-12-06: recent tilts

Joe wants the read to separate near-term (1-3 month) tactical tilts from the 2-5 year strategy. He chose
to store recent trades with a 30-day look-back:

- `trades` table (migration `20261208000000_recent_trades.sql`): buys and sells from SnapTrade
  transactions, pruned to 30 days by each sync; `accounts.trades_loaded_at` loads the window once.
- `src/lib/insights/activity.ts` nets trades per holding against today's positions into `recentMoves`
  (opened, added, trimmed, closed; bought or sold; when; size as a share of total value; move since the
  trade). No dollar amounts. `market` adds SPY, QQQ and AGG moves over one and three months. Options carry
  `monthsToExpiry`.
- New output field `tactical` (at most 2 bullets, may be empty), shown as "Recent tilts" in the card.
  `PROMPT_VERSION` 4. Futures in the manual account stay invisible.

## Left to the builder

- Exact mapping of market-portfolio classes to the app's asset classes (e.g. gold and commodities,
  crypto, cash), and weight thresholds for staleness and guardrails.
- Prompt wording, JSON schema field names, UI copy and loading states.
- Background mechanism (Next `after()` vs a route handler) within Vercel Hobby limits.
- How to render the per-class notes (hover card vs expandable list), matching the existing cards.

## Open before planning

- Joe to review both knowledge files and the gaps listed in them.
- Confirm the opt-out and the Settings privacy note are wanted for v1.
