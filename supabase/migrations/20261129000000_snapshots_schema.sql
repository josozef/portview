-- Snapshot model (spec: docs/superpowers/specs/2026-11-29-portfolio-import-design.md §6.1).
-- Replaces the transaction ledger: PortView stores daily account values, current
-- positions only, and cash flows. No trade history.

-- Drop the ledger scaffold (it never held real data) ------------------------

drop view if exists public.holdings;
drop table if exists public.transactions;
drop table if exists public.asset_prices;
drop table if exists public.portfolios;
drop type if exists public.transaction_type;
drop type if exists public.asset_class;

-- Enums --------------------------------------------------------------------

create type public.account_type as enum ('brokerage', 'ira', 'roth', 'hsa', 'futures', 'other');
create type public.account_source as enum ('snaptrade', 'manual', 'csv');
create type public.snapshot_source as enum ('sync', 'backfill', 'manual', 'csv');
create type public.position_kind as enum (
  'stock', 'etf', 'mutual_fund', 'bond', 'option', 'future', 'cash_equivalent', 'other'
);
create type public.flow_kind as enum (
  'deposit', 'withdrawal', 'transfer_in', 'transfer_out', 'securities_in', 'securities_out', 'internal'
);
create type public.flow_status as enum ('auto', 'confirmed', 'ignored', 'needs_review');
create type public.connection_status as enum ('active', 'error', 'disabled');

-- Allowlist ----------------------------------------------------------------

create table public.allowed_emails (
  email text primary key check (email = lower(email))
);

-- Provider connections (one SnapTrade key per user) --------------------------

create table public.provider_connections (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider                text not null default 'snaptrade' check (provider in ('snaptrade')),
  client_id               text not null,
  consumer_key_ciphertext text not null,
  key_type                text not null default 'personal' check (key_type in ('personal', 'commercial')),
  status                  public.connection_status not null default 'active',
  last_synced_at          timestamptz,
  last_error              text,
  created_at              timestamptz not null default now(),
  unique (user_id, provider)
);

-- Accounts -----------------------------------------------------------------

create table public.accounts (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  connection_id       uuid references public.provider_connections (id) on delete set null,
  external_account_id text,
  institution         text,
  display_name        text not null check (char_length(display_name) between 1 and 100),
  account_type        public.account_type not null default 'other',
  source              public.account_source not null,
  group_name          text check (group_name is null or char_length(group_name) between 1 and 50),
  include_in_totals   boolean not null default true,
  -- Manual futures account: the brokerage account whose futures sweeps it mirrors.
  linked_account_id   uuid references public.accounts (id) on delete set null,
  first_tracked_on    date,
  archived_at         timestamptz,
  created_at          timestamptz not null default now(),
  unique (user_id, external_account_id),
  check (source <> 'snaptrade' or external_account_id is not null)
);

create index accounts_user_id_idx on public.accounts (user_id);

-- Daily account values: the only history kept ---------------------------------

create table public.account_snapshots (
  account_id    uuid not null references public.accounts (id) on delete cascade,
  as_of_date    date not null,
  total_value   numeric(20, 6) not null,
  cash_value    numeric(20, 6),
  source        public.snapshot_source not null,
  is_estimated  boolean not null default false,
  -- First sync row after a backfill: the step from backfill to it is not a return.
  is_rebaseline boolean not null default false,
  created_at    timestamptz not null default now(),
  primary key (account_id, as_of_date)
);

-- Current positions only (each sync replaces an account's rows) ---------------

create table public.positions (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid not null references public.accounts (id) on delete cascade,
  symbol           text not null,
  description      text,
  kind             public.position_kind not null,
  units            numeric(28, 10) not null,           -- signed: negative = short
  price            numeric(20, 6),
  multiplier       numeric(12, 4) not null default 1,
  market_value     numeric(20, 6),                     -- units × price × multiplier
  cost_basis_total numeric(20, 6),                     -- units × cost per unit × multiplier
  currency         char(3) not null default 'USD',
  as_of            timestamptz not null default now(),
  underlying_symbol text,
  option_type      text check (option_type is null or option_type in ('call', 'put')),
  strike           numeric(20, 6),
  expiration_date  date,
  raw              jsonb
);

create index positions_account_id_idx on public.positions (account_id);

-- Cash flows: money in or out of an account -----------------------------------

create table public.cash_flows (
  id              uuid primary key default gen_random_uuid(),
  account_id      uuid not null references public.accounts (id) on delete cascade,
  flow_date       date not null,
  amount          numeric(20, 6),                      -- signed, + into account; null = unpriced
  kind            public.flow_kind not null,
  status          public.flow_status not null default 'auto',
  external_txn_id text not null,
  description     text,
  raw             jsonb,
  created_at      timestamptz not null default now(),
  unique (account_id, external_txn_id)
);

create index cash_flows_account_date_idx on public.cash_flows (account_id, flow_date);

-- Shared market data (written by the service role only) ------------------------

create table public.benchmark_prices (
  symbol     text not null,
  price_date date not null,
  adj_close  numeric(20, 6) not null,
  primary key (symbol, price_date)
);

create table public.risk_free_rates (
  rate_date   date primary key,
  annual_rate numeric(10, 6) not null
);

-- Sync log -------------------------------------------------------------------

create table public.sync_runs (
  id              uuid primary key default gen_random_uuid(),
  connection_id   uuid not null references public.provider_connections (id) on delete cascade,
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  status          text not null check (status in ('ok', 'error')),
  accounts_synced integer not null default 0,
  error           text
);

create index sync_runs_connection_idx on public.sync_runs (connection_id, started_at desc);

-- Row-level security -----------------------------------------------------------

alter table public.allowed_emails       enable row level security;
alter table public.provider_connections enable row level security;
alter table public.accounts             enable row level security;
alter table public.account_snapshots    enable row level security;
alter table public.positions            enable row level security;
alter table public.cash_flows           enable row level security;
alter table public.benchmark_prices     enable row level security;
alter table public.risk_free_rates      enable row level security;
alter table public.sync_runs            enable row level security;

-- allowed_emails: no policies for anon/authenticated (only the auth hook reads it).
revoke all on public.allowed_emails from anon, authenticated;
grant select on public.allowed_emails to supabase_auth_admin;
create policy "Auth hook reads the allowlist"
  on public.allowed_emails for select
  to supabase_auth_admin
  using (true);

create policy "Users manage their own connections"
  on public.provider_connections for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The ciphertext is never readable from the browser: column-level grants.
revoke select on public.provider_connections from anon, authenticated;
grant select (id, user_id, provider, client_id, key_type, status, last_synced_at, last_error, created_at)
  on public.provider_connections to authenticated;

create view public.provider_connections_public with (security_invoker = true) as
select id, user_id, provider, client_id, key_type, status, last_synced_at, last_error, created_at
from public.provider_connections;

create policy "Users manage their own accounts"
  on public.accounts for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage snapshots of their accounts"
  on public.account_snapshots for all
  to authenticated
  using (exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())));

create policy "Users manage positions in their accounts"
  on public.positions for all
  to authenticated
  using (exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())));

create policy "Users manage cash flows in their accounts"
  on public.cash_flows for all
  to authenticated
  using (exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())));

create policy "Users read sync runs of their connections"
  on public.sync_runs for select
  to authenticated
  using (exists (
    select 1 from public.provider_connections c
    where c.id = connection_id and c.user_id = (select auth.uid())
  ));

create policy "Signed-in users read benchmark prices"
  on public.benchmark_prices for select to authenticated using (true);
create policy "Signed-in users read risk-free rates"
  on public.risk_free_rates for select to authenticated using (true);

-- Auth: allowlist hook and check ------------------------------------------------

-- Supabase "Before User Created" hook. Enable it in the dashboard
-- (Authentication → Hooks) pointing at this function.
create function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.allowed_emails
    where email = lower(event -> 'user' ->> 'email')
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object('message', 'This app is invite-only.', 'http_code', 403)
  );
end;
$$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

-- Used by the app layout to reject sessions created before the hook was enabled.
create function public.current_user_is_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.allowed_emails e
    join auth.users u on lower(u.email) = e.email
    where u.id = (select auth.uid())
  );
$$;

revoke execute on function public.current_user_is_allowed() from public, anon;
grant execute on function public.current_user_is_allowed() to authenticated;
