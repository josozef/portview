-- Recent trades: buys and sells from broker transactions, kept for a rolling window only
-- (the sync deletes rows older than 30 days). They let the AI portfolio read tell recent,
-- tactical moves from long-held positions. Written by the sync (service role).
create table public.trades (
  id                uuid primary key default gen_random_uuid(),
  account_id        uuid not null,
  user_id           uuid not null default auth.uid(),
  trade_date        date not null,
  symbol            text not null,
  instrument_kind   text,
  action            text not null check (action in ('buy', 'sell')),
  units             numeric(20, 6) not null check (units >= 0),
  price             numeric(20, 6),
  option_type       text check (option_type in ('call', 'put')),
  underlying_symbol text,
  external_txn_id   text not null,
  created_at        timestamptz not null default now(),
  unique (account_id, external_txn_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

create index trades_user_date_idx on public.trades (user_id, trade_date);

alter table public.trades enable row level security;
create policy "Users read their trades"
  on public.trades for select to authenticated
  using ((select auth.uid()) = user_id);

-- When an account's recent trades were first loaded (null = load the full window on the next sync).
alter table public.accounts add column trades_loaded_at timestamptz;
