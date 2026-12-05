# PortSniper setup (one-time, by hand)

PortSniper runs at **https://portsniper.com**. Do these in order. Steps 1–4 are needed before you can sign in; 5–7 before syncing.

## 1. Domain on Vercel

1. Vercel → Project → Settings → Domains: add `portsniper.com` and `www.portsniper.com`, and set `www` to redirect to `portsniper.com`.
2. At your domain registrar, add the DNS records Vercel shows (an `A` record for the apex and a `CNAME` for `www`). Wait until both show "Valid Configuration".

## 2. Supabase project

1. Create a free project at https://supabase.com/dashboard.
2. Project Settings → API: copy the **Project URL**, the **publishable key**, and the **secret key**.
3. Put them in `.env.local` (local) and in Vercel → Project → Settings → Environment Variables (all environments):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (server-only; never prefix with `NEXT_PUBLIC_`)
4. Apply the schema: `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push --remote` (without `--remote`, recent CLI versions target a local Docker database).

## 3. Google sign-in

1. Google Cloud Console → APIs & Services → OAuth consent screen (Branding):
   - App name `PortSniper`, home page `https://portsniper.com`.
   - Authorized domains: `portsniper.com` and `supabase.co`.
2. Credentials → Create credentials → OAuth client ID → Web application:
   - Authorized JavaScript origins: `https://portsniper.com` and `http://localhost:3000`.
   - Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback` (Google sends users back to Supabase, which then sends them to PortSniper).
3. Supabase → Authentication → Sign In / Providers → Google: enable it and paste the client ID and secret.
4. Supabase → Authentication → URL Configuration:
   - Site URL: `https://portsniper.com`
   - Redirect URLs: `https://portsniper.com/**`, `http://localhost:3000/**`, and `https://*-joe-mcneils-projects.vercel.app/**` (preview deployments).

Google's sign-in screen will say "continue to <project-ref>.supabase.co". Showing `portsniper.com` there instead needs Supabase's paid custom-domain add-on; it is optional.

## 4. Allowlist

1. Supabase → SQL editor: `insert into public.allowed_emails (email) values ('you@gmail.com');`
2. Supabase → Authentication → Hooks → "Before User Created" → Postgres function → `public.hook_before_user_created`.

Only emails in `allowed_emails` can sign in. Add your friend the same way later.

## 5. Server secrets

Generate and add to Vercel (and `.env.local`):

- `PORTSNIPER_ENCRYPTION_KEY`: `openssl rand -base64 32`. Losing it means re-entering SnapTrade keys.
- `CRON_SECRET`: `openssl rand -hex 32`. Vercel Cron sends it automatically.

## 6. Market data keys

- `TIINGO_API_KEY`: free account at https://www.tiingo.com → API token.
- `FRED_API_KEY`: free key at https://fred.stlouisfed.org/docs/api/api_key.html.
- `EODHD_API_KEY` (optional): EODHD "Equity analyst (Fundamentals)" plan at https://eodhd.com/pricing. Fills fund look-through (sectors, regions, size, top exposures); skipped when unset.

Then backfill once: `npx tsx --env-file=.env.local scripts/backfill-market-data.ts`. After that the nightly job keeps it current.

## 7. SnapTrade

In https://dashboard.snaptrade.com → Add-ons, keep **balance history** enabled. Then in PortSniper → Settings,
paste your Client ID and Consumer Key and link your brokerages. Linking sends you to SnapTrade and back to
whichever address you started from (portsniper.com or localhost), so no SnapTrade URL setting is needed.
