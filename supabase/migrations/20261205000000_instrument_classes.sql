-- Instrument classes: what each symbol moves with (asset class and sub-class), for the
-- dashboard's diversification views. Shared rows are seeded here and written by the
-- service role only; each user can override or add symbols in user_instrument_classes.
-- Futures roots are stored with a leading slash (e.g. /GC); options use their underlying.

create table public.instrument_classes (
  symbol       text primary key check (symbol = upper(btrim(symbol)) and symbol <> ''),
  asset_class  text not null,
  sub_class    text,
  direction    smallint not null default 1 check (direction in (1, -1)),
  tags         text[] not null default '{}',
  look_through boolean not null default false,
  note         text,
  constraint instrument_classes_class_check check (
    asset_class in ('equities', 'bonds', 'commodities', 'currencies', 'cash', 'other')
    and (
      sub_class is null
      or (asset_class = 'commodities' and sub_class in ('precious_metals', 'industrial_metals', 'energy', 'softs_agriculture', 'broad_commodities'))
      or (asset_class = 'currencies' and sub_class in ('fiat', 'crypto'))
    )
  )
);

create table public.user_instrument_classes (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  symbol      text not null check (symbol = upper(btrim(symbol)) and symbol <> ''),
  asset_class text not null,
  sub_class   text,
  direction   smallint not null default 1 check (direction in (1, -1)),
  tags        text[] not null default '{}',
  created_at  timestamptz not null default now(),
  primary key (user_id, symbol),
  constraint user_instrument_classes_class_check check (
    asset_class in ('equities', 'bonds', 'commodities', 'currencies', 'cash', 'other')
    and (
      sub_class is null
      or (asset_class = 'commodities' and sub_class in ('precious_metals', 'industrial_metals', 'energy', 'softs_agriculture', 'broad_commodities'))
      or (asset_class = 'currencies' and sub_class in ('fiat', 'crypto'))
    )
  )
);

-- Manual accounts carry a value but no classified positions: an optional class for the
-- whole account (overrides the futures-account-as-cash default).
alter table public.accounts add column asset_class text, add column sub_class text;
alter table public.accounts add constraint accounts_asset_class_check check (
  (asset_class is null and sub_class is null)
  or (
    asset_class in ('equities', 'bonds', 'commodities', 'currencies', 'cash', 'other')
    and (
      sub_class is null
      or (asset_class = 'commodities' and sub_class in ('precious_metals', 'industrial_metals', 'energy', 'softs_agriculture', 'broad_commodities'))
      or (asset_class = 'currencies' and sub_class in ('fiat', 'crypto'))
    )
  )
);

alter table public.instrument_classes      enable row level security;
alter table public.user_instrument_classes enable row level security;

create policy "Signed-in users read instrument classes"
  on public.instrument_classes for select to authenticated using (true);

create policy "Users manage their own instrument classes"
  on public.user_instrument_classes for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Seed ------------------------------------------------------------------------

insert into public.instrument_classes (symbol, asset_class, sub_class, direction, tags, look_through, note)
select s.symbol, s.asset_class, s.sub_class, s.direction, s.tags, s.look_through, s.note
from (values
  -- Equity funds (look-through)
  ('SPY', 'equities', null, 1, '{}'::text[], true, null),
  ('QQQ', 'equities', null, 1, '{}', true, null),
  ('MCHI', 'equities', null, 1, '{}', true, null),
  ('INDA', 'equities', null, 1, '{}', true, null),
  ('TAN', 'equities', null, 1, '{}', true, null),
  ('VTI', 'equities', null, 1, '{}', true, null),
  ('VOO', 'equities', null, 1, '{}', true, null),
  ('IVV', 'equities', null, 1, '{}', true, null),
  ('VXUS', 'equities', null, 1, '{}', true, null),
  ('VEA', 'equities', null, 1, '{}', true, null),
  ('VWO', 'equities', null, 1, '{}', true, null),
  ('EFA', 'equities', null, 1, '{}', true, null),
  ('EEM', 'equities', null, 1, '{}', true, null),
  ('IWM', 'equities', null, 1, '{}', true, null),
  ('DIA', 'equities', null, 1, '{}', true, null),
  -- Miners: equities, tagged commodity-linked
  ('COPX', 'equities', null, 1, '{commodity-linked}', true, 'Copper miners'),
  ('REMX', 'equities', null, 1, '{commodity-linked}', true, 'Rare earth and strategic metals miners'),
  ('XME', 'equities', null, 1, '{commodity-linked}', true, 'Metals and mining'),
  ('PICK', 'equities', null, 1, '{commodity-linked}', true, 'Global metals miners'),
  ('GDX', 'equities', null, 1, '{commodity-linked}', true, 'Gold miners'),
  ('GDXJ', 'equities', null, 1, '{commodity-linked}', true, 'Junior gold miners'),
  -- Inverse equity funds
  ('SH', 'equities', null, -1, '{inverse}', false, 'Inverse S&P 500'),
  ('PSQ', 'equities', null, -1, '{inverse}', false, 'Inverse Nasdaq-100'),
  ('SDS', 'equities', null, -1, '{inverse}', false, '2x inverse S&P 500'),
  ('SQQQ', 'equities', null, -1, '{inverse}', false, '3x inverse Nasdaq-100'),
  ('SPXU', 'equities', null, -1, '{inverse}', false, '3x inverse S&P 500'),
  -- Multi-asset
  ('HEFT', 'other', null, 1, '{multi-asset}', false, 'Hedgeye Fourth Turning, fund of funds with shorts'),
  -- Bonds
  ('STOT', 'bonds', null, 1, '{}', false, null),
  ('AGG', 'bonds', null, 1, '{}', false, null),
  ('BND', 'bonds', null, 1, '{}', false, null),
  ('BNDX', 'bonds', null, 1, '{}', false, null),
  ('TLT', 'bonds', null, 1, '{}', false, null),
  ('IEF', 'bonds', null, 1, '{}', false, null),
  ('SHY', 'bonds', null, 1, '{}', false, null),
  ('BIL', 'bonds', null, 1, '{}', false, null),
  ('SGOV', 'bonds', null, 1, '{}', false, null),
  ('LQD', 'bonds', null, 1, '{}', false, null),
  ('HYG', 'bonds', null, 1, '{}', false, null),
  ('TIP', 'bonds', null, 1, '{}', false, null),
  ('MUB', 'bonds', null, 1, '{}', false, null),
  ('VTEB', 'bonds', null, 1, '{}', false, null),
  ('TBF', 'bonds', null, -1, '{inverse}', false, 'Inverse 20+ year Treasury'),
  ('TBT', 'bonds', null, -1, '{inverse}', false, '2x inverse 20+ year Treasury'),
  ('TMV', 'bonds', null, -1, '{inverse}', false, '3x inverse 20+ year Treasury'),
  ('/ZN', 'bonds', null, 1, '{}', false, '10-year Treasury note future'),
  ('/ZB', 'bonds', null, 1, '{}', false, 'Treasury bond future'),
  ('/ZF', 'bonds', null, 1, '{}', false, '5-year Treasury note future'),
  ('/ZT', 'bonds', null, 1, '{}', false, '2-year Treasury note future'),
  ('/UB', 'bonds', null, 1, '{}', false, 'Ultra Treasury bond future'),
  -- Equity index futures
  ('/ES', 'equities', null, 1, '{}', false, 'E-mini S&P 500'),
  ('/MES', 'equities', null, 1, '{}', false, 'Micro E-mini S&P 500'),
  ('/NQ', 'equities', null, 1, '{}', false, 'E-mini Nasdaq-100'),
  ('/MNQ', 'equities', null, 1, '{}', false, 'Micro E-mini Nasdaq-100'),
  ('/RTY', 'equities', null, 1, '{}', false, 'E-mini Russell 2000'),
  ('/M2K', 'equities', null, 1, '{}', false, 'Micro E-mini Russell 2000'),
  ('/YM', 'equities', null, 1, '{}', false, 'E-mini Dow'),
  ('/MYM', 'equities', null, 1, '{}', false, 'Micro E-mini Dow'),
  -- Precious metals
  ('GLD', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('IAU', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('GLDM', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('SGOL', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('SLV', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('SIVR', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('PPLT', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('PALL', 'commodities', 'precious_metals', 1, '{}', false, null),
  ('/GC', 'commodities', 'precious_metals', 1, '{}', false, 'Gold future'),
  ('/MGC', 'commodities', 'precious_metals', 1, '{}', false, 'Micro gold future'),
  ('/SI', 'commodities', 'precious_metals', 1, '{}', false, 'Silver future'),
  ('/PL', 'commodities', 'precious_metals', 1, '{}', false, 'Platinum future'),
  ('/PA', 'commodities', 'precious_metals', 1, '{}', false, 'Palladium future'),
  -- Industrial metals
  ('CPER', 'commodities', 'industrial_metals', 1, '{}', false, null),
  ('DBB', 'commodities', 'industrial_metals', 1, '{}', false, null),
  ('/HG', 'commodities', 'industrial_metals', 1, '{}', false, 'Copper future'),
  -- Energy
  ('USO', 'commodities', 'energy', 1, '{}', false, null),
  ('BNO', 'commodities', 'energy', 1, '{}', false, null),
  ('UNG', 'commodities', 'energy', 1, '{}', false, null),
  ('UGA', 'commodities', 'energy', 1, '{}', false, null),
  ('DBO', 'commodities', 'energy', 1, '{}', false, null),
  ('/CL', 'commodities', 'energy', 1, '{}', false, 'Crude oil future'),
  ('/MCL', 'commodities', 'energy', 1, '{}', false, 'Micro crude oil future'),
  ('/NG', 'commodities', 'energy', 1, '{}', false, 'Natural gas future'),
  ('/RB', 'commodities', 'energy', 1, '{}', false, 'Gasoline future'),
  ('/HO', 'commodities', 'energy', 1, '{}', false, 'Heating oil future'),
  ('/BZ', 'commodities', 'energy', 1, '{}', false, 'Brent crude future'),
  -- Softs and agriculture
  ('DBA', 'commodities', 'softs_agriculture', 1, '{}', false, null),
  ('CORN', 'commodities', 'softs_agriculture', 1, '{}', false, null),
  ('WEAT', 'commodities', 'softs_agriculture', 1, '{}', false, null),
  ('SOYB', 'commodities', 'softs_agriculture', 1, '{}', false, null),
  ('CANE', 'commodities', 'softs_agriculture', 1, '{}', false, null),
  ('/ZC', 'commodities', 'softs_agriculture', 1, '{}', false, 'Corn future'),
  ('/ZS', 'commodities', 'softs_agriculture', 1, '{}', false, 'Soybean future'),
  ('/ZW', 'commodities', 'softs_agriculture', 1, '{}', false, 'Wheat future'),
  ('/KC', 'commodities', 'softs_agriculture', 1, '{}', false, 'Coffee future'),
  ('/SB', 'commodities', 'softs_agriculture', 1, '{}', false, 'Sugar future'),
  ('/CC', 'commodities', 'softs_agriculture', 1, '{}', false, 'Cocoa future'),
  ('/CT', 'commodities', 'softs_agriculture', 1, '{}', false, 'Cotton future'),
  ('/OJ', 'commodities', 'softs_agriculture', 1, '{}', false, 'Orange juice future'),
  ('/LE', 'commodities', 'softs_agriculture', 1, '{}', false, 'Live cattle future'),
  ('/HE', 'commodities', 'softs_agriculture', 1, '{}', false, 'Lean hog future'),
  -- Broad commodities
  ('FTGC', 'commodities', 'broad_commodities', 1, '{}', false, null),
  ('DBC', 'commodities', 'broad_commodities', 1, '{}', false, null),
  ('PDBC', 'commodities', 'broad_commodities', 1, '{}', false, null),
  ('GSG', 'commodities', 'broad_commodities', 1, '{}', false, null),
  ('BCI', 'commodities', 'broad_commodities', 1, '{}', false, null),
  ('COMT', 'commodities', 'broad_commodities', 1, '{}', false, null),
  -- Fiat currencies
  ('UUP', 'currencies', 'fiat', 1, '{}', false, 'US dollar bullish'),
  ('UDN', 'currencies', 'fiat', 1, '{}', false, 'US dollar bearish'),
  ('FXE', 'currencies', 'fiat', 1, '{}', false, null),
  ('FXY', 'currencies', 'fiat', 1, '{}', false, null),
  ('FXB', 'currencies', 'fiat', 1, '{}', false, null),
  ('FXF', 'currencies', 'fiat', 1, '{}', false, null),
  ('FXC', 'currencies', 'fiat', 1, '{}', false, null),
  ('FXA', 'currencies', 'fiat', 1, '{}', false, null),
  ('/6E', 'currencies', 'fiat', 1, '{}', false, 'Euro future'),
  ('/6J', 'currencies', 'fiat', 1, '{}', false, 'Yen future'),
  ('/6B', 'currencies', 'fiat', 1, '{}', false, 'Pound future'),
  ('/6A', 'currencies', 'fiat', 1, '{}', false, 'Australian dollar future'),
  ('/6C', 'currencies', 'fiat', 1, '{}', false, 'Canadian dollar future'),
  ('/6S', 'currencies', 'fiat', 1, '{}', false, 'Swiss franc future'),
  ('/DX', 'currencies', 'fiat', 1, '{}', false, 'US dollar index future'),
  -- Crypto
  ('IBIT', 'currencies', 'crypto', 1, '{}', false, null),
  ('FBTC', 'currencies', 'crypto', 1, '{}', false, null),
  ('GBTC', 'currencies', 'crypto', 1, '{}', false, null),
  ('BITB', 'currencies', 'crypto', 1, '{}', false, null),
  ('ARKB', 'currencies', 'crypto', 1, '{}', false, null),
  ('BITO', 'currencies', 'crypto', 1, '{}', false, null),
  ('ETHA', 'currencies', 'crypto', 1, '{}', false, null),
  ('ETHE', 'currencies', 'crypto', 1, '{}', false, null),
  ('/BTC', 'currencies', 'crypto', 1, '{}', false, 'Bitcoin future'),
  ('/MBT', 'currencies', 'crypto', 1, '{}', false, 'Micro bitcoin future'),
  ('/ETH', 'currencies', 'crypto', 1, '{}', false, 'Ether future'),
  ('/MET', 'currencies', 'crypto', 1, '{}', false, 'Micro ether future')
) as s(symbol, asset_class, sub_class, direction, tags, look_through, note)
on conflict (symbol) do nothing;
