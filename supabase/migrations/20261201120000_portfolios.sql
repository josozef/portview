-- Portfolios: named groups of a user's accounts (e.g. Safe, Risky). Replaces the free-text
-- accounts.group_name, which is copied over here and left in place, unused, until the app
-- version that reads portfolio_id is live; a later migration drops it.

create table public.portfolios (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 50 and name = btrim(name)),
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

alter table public.portfolios enable row level security;

create policy "Users manage their own portfolios"
  on public.portfolios for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- An account belongs to at most one portfolio, and only one of its owner's. Deleting a
-- portfolio leaves its accounts unassigned (clears portfolio_id only, not user_id).
alter table public.accounts add column portfolio_id uuid;
alter table public.accounts
  add constraint accounts_portfolio_same_owner_fkey
  foreign key (portfolio_id, user_id) references public.portfolios (id, user_id)
  on delete set null (portfolio_id);
create index accounts_portfolio_id_idx on public.accounts (portfolio_id);

-- Carry over existing group names.
insert into public.portfolios (user_id, name)
select distinct user_id, btrim(group_name)
from public.accounts
where group_name is not null and btrim(group_name) <> '';

update public.accounts a
set portfolio_id = p.id
from public.portfolios p
where p.user_id = a.user_id and p.name = btrim(a.group_name);
