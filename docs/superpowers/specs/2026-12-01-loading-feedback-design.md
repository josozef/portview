# Speed and click feedback — design

Approved 2026-12-01. A small change, delivered as its own PR. A follow-up PR adds the Portfolios table.

## Why

Every click feels like it didn't register. The cause is that each page or action waits on several Supabase round trips with nothing on screen showing progress, not event handling.

What was measured and checked:
- Local dev takes about 300–350 ms per page. About 170 ms of that is spent before the page does any work of its own: the proxy's sign-in check plus a `current_user_is_allowed` RPC on every request.
- Production's server code runs in `iad1` (Virginia), while Supabase runs in `us-west-2` (Oregon). That is about 70 ms per round trip, and pages make 3–4 of them in sequence.
- Pages render with `<Suspense>` and no fallback, and there is no `loading.tsx`, so the old page stays on screen until the new one arrives.
- Action buttons are plain submit buttons with no pending state. Sync can take many seconds.

## Goals

- Something visibly changes within one frame of any click: a nav link, a tab/toggle link, or an action button.
- Fewer and closer round trips per request.

Non-goals: caching page data, or changing what any page shows.

## Design

1. **Loading placeholders.** Each signed-in page gets a skeleton fallback that matches its layout:
   - dashboard, holdings, cash flows, settings;
   - added both as the page's `<Suspense fallback>` and as a `loading.tsx`.
   With Cache Components and prefetching, a nav click then shows the new page's header and skeleton immediately.
2. **Pending links.** `SegmentedLinks` (dashboard portfolio and range tabs, holdings view and group toggles) and the top nav use `useLinkStatus` to dim and pulse the clicked link until the new page arrives. This matters most for search-param changes, where the page stays mounted and no loading state appears.
3. **Pending buttons.** A `SubmitButton` client component built on `useFormStatus`:
   - while the action runs: disabled, with a spinner;
   - when it finishes: an optional short "Saved" confirmation for about 2 s.
   It replaces the plain submit buttons in:
   - Settings: Reconnect, Link a brokerage, Sync now, Disconnect, account Save;
   - Cash flows: Add, Save, Confirm, Ignore;
   - the avatar menu's Sign out.
   Forms that already use `useActionState` keep their own pending text.
4. **Region.** `vercel.json` gets `"regions": ["pdx1"]`, next to Supabase `us-west-2`.
5. **Allowlist check.** The proxy calls the allowlist RPC only for document requests and server actions (POST). It skips it for RSC navigation and prefetch GETs (`RSC: 1` header).
   - The sign-in check (`getClaims`) still runs on every request; it verifies the ES256 token locally.
   - The Before User Created hook still blocks new non-allowlisted users.
   - A user removed from the allowlist is signed out on their next full page load or action.
6. **Fewer sequential queries.** The holdings page starts its dividend query alongside the rest instead of after it, where the data doesn't depend on earlier results.

## Left to the builder

Skeleton shapes, spinner icon (lucide `Loader2`), exact timings.
