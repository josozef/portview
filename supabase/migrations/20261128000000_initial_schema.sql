-- PortView initial schema.
-- Model: a user owns portfolios; each portfolio has a ledger of transactions.
-- Current holdings are derived from transactions (see the `holdings` view),
-- so the ledger is the single source of truth.

create type public.asset_class as enum (
  'stock', 'etf', 'mutual_fund', 'bond', 'crypto', 'cash', 'other'
);

create type public.transaction_type as enum (
  'buy', 'sell', 'dividend', 'interest', 'deposit', 'withdrawal', 'fee', 'split'
);

-- Portfolios ---------------------------------------------------------------

create table public.portfolios (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 100),
  base_currency char(3) not null default 'USD',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index portfolios_user_id_idx on public.portfolios (user_id);

-- Transactions -------------------------------------------------------------

create table public.transactions (
  id           uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.portfolios (id) on delete cascade,
  type         public.transaction_type not null,
  symbol       text,                         -- null for cash-only rows (deposit, withdrawal, fee)
  asset_class  public.asset_class,
  quantity     numeric(28, 10) not null default 0 check (quantity >= 0),
  price        numeric(20, 6)  not null default 0 check (price >= 0),
  fees         numeric(20, 6)  not null default 0 check (fees >= 0),
  currency     char(3) not null default 'USD',
  executed_at  timestamptz not null default now(),
  notes        text,
  created_at   timestamptz not null default now(),
  constraint transactions_symbol_required
    check (type not in ('buy', 'sell', 'dividend', 'split') or symbol is not null)
);

create index transactions_portfolio_executed_idx
  on public.transactions (portfolio_id, executed_at desc);
create index transactions_symbol_idx on public.transactions (symbol);

-- Price cache (filled later by a scheduled job / market data API) -----------

create table public.asset_prices (
  symbol     text primary key,
  price      numeric(20, 6) not null,
  currency   char(3) not null default 'USD',
  as_of      timestamptz not null default now()
);

-- updated_at trigger -------------------------------------------------------

create function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger portfolios_set_updated_at
  before update on public.portfolios
  for each row execute function public.set_updated_at();

-- Holdings view ------------------------------------------------------------
-- Net quantity and simple average cost per symbol. security_invoker makes the
-- view respect the caller's RLS on the underlying tables.
-- Splits are not yet applied; handle them when adding split support.

create view public.holdings with (security_invoker = true) as
select
  t.portfolio_id,
  t.symbol,
  max(t.asset_class::text)::public.asset_class as asset_class,
  sum(case t.type when 'buy' then t.quantity when 'sell' then -t.quantity else 0 end) as quantity,
  case
    when sum(case when t.type = 'buy' then t.quantity else 0 end) = 0 then 0
    else sum(case when t.type = 'buy' then t.quantity * t.price + t.fees else 0 end)
       / sum(case when t.type = 'buy' then t.quantity else 0 end)
  end as average_cost,
  p.price as last_price,
  p.as_of as price_as_of
from public.transactions t
left join public.asset_prices p on p.symbol = t.symbol
where t.symbol is not null
group by t.portfolio_id, t.symbol, p.price, p.as_of;

-- Row-level security -------------------------------------------------------

alter table public.portfolios   enable row level security;
alter table public.transactions enable row level security;
alter table public.asset_prices enable row level security;

create policy "Users manage their own portfolios"
  on public.portfolios for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage transactions in their portfolios"
  on public.transactions for all
  to authenticated
  using (exists (
    select 1 from public.portfolios p
    where p.id = portfolio_id and p.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.portfolios p
    where p.id = portfolio_id and p.user_id = (select auth.uid())
  ));

-- Prices are shared reference data: readable by signed-in users, written only
-- by the service role (which bypasses RLS).
create policy "Signed-in users can read prices"
  on public.asset_prices for select
  to authenticated
  using (true);
