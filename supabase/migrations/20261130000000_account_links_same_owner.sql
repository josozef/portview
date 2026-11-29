-- An account may only link to its owner's own brokerage account and connection.
-- RLS checks accounts.user_id, but plain foreign keys accept any user's UUID, and the
-- service-role sync copies sweep flows along linked_account_id. Composite foreign keys
-- that include user_id close that path.

alter table public.provider_connections add constraint provider_connections_id_user_key unique (id, user_id);
alter table public.accounts add constraint accounts_id_user_key unique (id, user_id);

alter table public.accounts drop constraint accounts_connection_id_fkey;
alter table public.accounts
  add constraint accounts_connection_same_owner_fkey
  foreign key (connection_id, user_id) references public.provider_connections (id, user_id)
  on delete set null (connection_id);

alter table public.accounts drop constraint accounts_linked_account_id_fkey;
alter table public.accounts
  add constraint accounts_linked_account_same_owner_fkey
  foreign key (linked_account_id, user_id) references public.accounts (id, user_id)
  on delete set null (linked_account_id);
