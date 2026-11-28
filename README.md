# PortView

A personal investment portfolio tracker built with Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui and Supabase, deployed on Vercel.

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm run dev
```

Open http://localhost:3000. Without Supabase env vars the app runs on sample data.

## Database setup (Supabase)

1. Create a free project at https://supabase.com/dashboard.
2. Apply the schema: open **SQL Editor**, paste `supabase/migrations/20261128000000_initial_schema.sql`, and run it.
   (Or with the Supabase CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)
3. Copy the project URL and publishable key from **Project Settings → API** into `.env.local`.
4. Optional: regenerate types with `npx supabase gen types typescript --project-id <ref> > src/types/database.ts`.

## Deploying to Vercel

1. Import `josozef/portview` in Vercel (framework preset: Next.js, no overrides needed).
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` under **Settings → Environment Variables** for Production, Preview and Development.
   Alternatively, add Supabase from the Vercel Marketplace, which provisions the project and sets env vars for you.
3. Redeploy after adding env vars.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
