-- Dividends: actual cash received (from broker transactions) and per-share history
-- (from Tiingo) for yield and income estimates.

-- Received dividends, one row per broker DIVIDEND transaction. Written by the sync (service role).
create table public.dividends (
  id              uuid primary key default gen_random_uuid(),
  account_id      uuid not null,
  user_id         uuid not null default auth.uid(),
  pay_date        date not null,
  symbol          text not null,
  amount          numeric(20, 6) not null,           -- signed as reported; received cash is positive
  external_txn_id text not null,
  description     text,
  raw             jsonb,
  created_at      timestamptz not null default now(),
  unique (account_id, external_txn_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

create index dividends_user_date_idx on public.dividends (user_id, pay_date);

alter table public.dividends enable row level security;
create policy "Users read their dividends"
  on public.dividends for select to authenticated
  using ((select auth.uid()) = user_id);

-- When an account's dividend history was first loaded (null = reload it on the next sync).
alter table public.accounts add column dividends_loaded_at timestamptz;

-- Shared market data: per-share dividends by ex-date, split-adjusted to current shares.
create table public.dividend_events (
  symbol           text not null,
  ex_date          date not null,
  amount_per_share numeric(20, 8) not null,
  primary key (symbol, ex_date)
);

create table public.dividend_symbols (
  symbol       text primary key,
  refreshed_at timestamptz,
  last_error   text
);

alter table public.dividend_events  enable row level security;
alter table public.dividend_symbols enable row level security;
create policy "Signed-in users read dividend events"
  on public.dividend_events for select to authenticated using (true);
create policy "Signed-in users read dividend symbols"
  on public.dividend_symbols for select to authenticated using (true);
