-- Fund look-through (EODHD fundamentals, refreshed nightly by the service role).
-- fund_exposures: what each held fund owns (sector, region and size weights as fractions,
-- holdings with their weights). security_profiles: sector, region and size of held stocks.

create table public.fund_exposures (
  symbol            text primary key check (symbol = upper(btrim(symbol)) and symbol <> ''),
  usable            boolean not null default false,
  sector_weights    jsonb not null default '{}',
  region_weights    jsonb not null default '{}',
  size_weights      jsonb not null default '{}',
  holdings          jsonb not null default '[]',
  holdings_count    integer,
  source_updated_at date,
  refreshed_at      timestamptz,
  last_error        text
);

create table public.security_profiles (
  symbol       text primary key check (symbol = upper(btrim(symbol)) and symbol <> ''),
  name         text,
  sector       text,
  industry     text,
  country      text,
  region       text,
  market_cap   numeric(24, 2),
  refreshed_at timestamptz,
  last_error   text
);

alter table public.fund_exposures    enable row level security;
alter table public.security_profiles enable row level security;

create policy "Signed-in users read fund exposures"
  on public.fund_exposures for select to authenticated using (true);
create policy "Signed-in users read security profiles"
  on public.security_profiles for select to authenticated using (true);
