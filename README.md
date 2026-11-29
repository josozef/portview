# PortSniper

A personal investment portfolio tracker at https://portsniper.com. It imports current positions and daily balances from brokerages through SnapTrade, tracks deposits and withdrawals, and shows time-weighted returns against benchmarks. Built with Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui and Supabase, deployed on Vercel.

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in the keys (see docs/setup.md)
npm run dev
```

Open http://localhost:3000. Without Supabase env vars the app renders with a setup notice and no data.

## Setup

One-time setup (domain, Supabase, Google sign-in, allowlist, secrets, market data, SnapTrade) is in [docs/setup.md](docs/setup.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build (also type-checks) |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest suite |
