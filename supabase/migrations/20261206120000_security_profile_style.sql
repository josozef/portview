-- Valuation and growth per stock, for the equity style box (value / blend / growth).
-- From EODHD fundamentals (Valuation and Highlights). Fractions, not percents: 0.117 = 11.7%.
alter table public.security_profiles
  add column trailing_pe     numeric,
  add column forward_pe      numeric,
  add column price_book      numeric,
  add column price_sales     numeric,
  add column dividend_yield  numeric,
  add column revenue_growth  numeric,
  add column earnings_growth numeric;

-- Profiles fetched before these columns existed have none of them: make them due at the next refresh.
update public.security_profiles set refreshed_at = null;
