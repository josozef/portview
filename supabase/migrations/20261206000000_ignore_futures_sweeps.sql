-- Futures sweeps move cash between the brokerage and futures sides of one Schwab account.
-- They are never money in or out, and new syncs no longer record them (src/lib/flows/classify.ts).
-- Existing rows: the brokerage side is kept but ignored, so it stays visible on Cash flows;
-- the copies mirrored onto manual futures accounts are removed.

update public.cash_flows
set status = 'ignored'
where kind = 'internal'
  and external_txn_id not like 'mirror:%'
  and description ilike '%futures%';

delete from public.cash_flows
where kind = 'internal'
  and external_txn_id like 'mirror:%';
