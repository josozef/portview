-- Sample prices for local development (`supabase db reset` runs this file).
insert into public.asset_prices (symbol, price) values
  ('VTI', 285.40),
  ('AAPL', 232.10),
  ('BND', 73.25)
on conflict (symbol) do nothing;
