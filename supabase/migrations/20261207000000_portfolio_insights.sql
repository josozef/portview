-- AI portfolio read: one cached assessment per user and scope ('all' or a portfolio id), rebuilt when
-- its fingerprint (holdings and rounded weights + knowledge version) goes stale. content is the model's
-- structured answer. user_preferences holds the per-user opt-out.

create table public.portfolio_insights (
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scope             text not null check (scope <> ''),
  status            text not null check (status in ('ready', 'generating', 'failed')),
  fingerprint       text,
  weights           jsonb,
  knowledge_version text,
  model             text,
  content           jsonb,
  generated_at      timestamptz,
  started_at        timestamptz,
  error             text,
  refresh_day       date,
  refresh_count     integer not null default 0,
  primary key (user_id, scope)
);

create table public.user_preferences (
  user_id             uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ai_insights_enabled boolean not null default true
);

alter table public.portfolio_insights enable row level security;
alter table public.user_preferences   enable row level security;

-- Read-only for users: the server writes with the service role after checking who is signed in, so a
-- user can't reset their own refresh cap or force regeneration (both spend the app's API budget).
create policy "Users read their own portfolio insights"
  on public.portfolio_insights for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users manage their own preferences"
  on public.user_preferences for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
