-- GT engine state and optimistic-concurrency writer.
-- The GT action engine loads this single JSON document, applies one action and
-- writes it back only if the version still matches, which serialises actions.

create table if not exists public.gt3_state (
  id          text primary key default 'default',
  data        jsonb not null,
  version     bigint not null default 0,
  updated_at  timestamptz not null default now()
);

alter table public.gt3_state enable row level security;
revoke all on public.gt3_state from anon, authenticated;

create or replace function public.gt3_save_state(p_data jsonb, p_version bigint)
returns bigint
language sql
security definer
set search_path = public
as $$
  update public.gt3_state
     set data = p_data,
         version = version + 1,
         updated_at = now()
   where id = 'default'
     and version = p_version
  returning version;
$$;

revoke all on function public.gt3_save_state(jsonb, bigint) from public;
revoke all on function public.gt3_save_state(jsonb, bigint) from anon, authenticated;

comment on table public.gt3_state is 'Serialised GT engine state (cars, listings, teams, garages, entries, ledger).';
