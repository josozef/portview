# PortView setup (one-time, by hand)

Do these in order. Steps 1–3 are needed before you can sign in; 4–6 before syncing.

## 1. Supabase project

1. Create a free project at https://supabase.com/dashboard.
2. Project Settings → API: copy the **Project URL**, the **publishable key**, and the **secret key**.
3. Put them in `.env.local` (local) and in Vercel → Project → Settings → Environment Variables (all environments):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (server-only; never prefix with `NEXT_PUBLIC_`)
4. Apply the schema: `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`.

## 2. Google sign-in

1. Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application.
2. Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Supabase → Authentication → Sign In / Providers → Google: enable it and paste the client ID and secret.
4. Supabase → Authentication → URL Configuration: set Site URL to your Vercel production URL and add
   `http://localhost:3000/**` and `https://*.vercel.app/**` to Redirect URLs.

## 3. Allowlist

1. Supabase → SQL editor: `insert into public.allowed_emails (email) values ('you@gmail.com');`
2. Supabase → Authentication → Hooks → "Before User Created" → Postgres function → `public.hook_before_user_created`.

Only emails in `allowed_emails` can create an account. Add your friend the same way later.

## 4. Server secrets

Generate and add to Vercel (and `.env.local`):

- `PORTVIEW_ENCRYPTION_KEY`: `openssl rand -base64 32`. Losing it means re-entering SnapTrade keys.
- `CRON_SECRET`: `openssl rand -hex 32`. Vercel Cron sends it automatically.

## 5. Market data keys

- `TIINGO_API_KEY`: free account at https://www.tiingo.com → API token.
- `FRED_API_KEY`: free key at https://fred.stlouisfed.org/docs/api/api_key.html.

Then backfill once: `npx tsx --env-file=.env.local scripts/backfill-market-data.ts`. After that the nightly job keeps it current.

## 6. SnapTrade

In https://dashboard.snaptrade.com → Add-ons, keep **balance history** enabled. Then in PortView → Settings,
paste your Client ID and Consumer Key and link your brokerages.
